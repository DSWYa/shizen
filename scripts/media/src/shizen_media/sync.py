"""Line up a downloaded subtitle file with *this* release of an episode.

Subtitles found online are usually timed to a different release (TV vs Blu-ray,
another encode, 25 vs 23.976 fps), so lines can be seconds early or late. We
compare "someone is talking" over time in the subtitle against voice-activity
detection (Silero VAD) on the episode's own Japanese audio track. Machine
transcript timings are too coarse for this: Whisper segments run back to back.

1. A global offset (and an fps-mismatch speed factor) by cross-correlation.
2. A local refinement per few-minute window, because releases often differ in
   the length of an opening, eyecatch or ad break.

Numbers are reported honestly: `score` is the share of subtitle speech time
that lands on reference speech after the shift.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Sequence

HOP_S = 0.02
SCALES = (1.0, 25 / 23.976, 23.976 / 25)
MAX_SHIFT_S = 300.0
WINDOW_S = 180.0
LOCAL_SHIFT_S = 8.0

Interval = tuple[int, int]  # ms


@dataclass
class SyncResult:
    offset_ms: int
    scale: float
    score: float
    baseline: float
    applied: bool
    # (start_ms in the original subtitle timeline, extra offset in ms) per refined window
    local: list[tuple[int, int]] = field(default_factory=list)

    def describe(self) -> str:
        if not self.applied:
            return f"timing kept (already lines up: {self.baseline:.0%} of subtitle speech on detected speech)"
        parts = [f"shifted {self.offset_ms / 1000:+.2f} s"]
        if self.scale != 1.0:
            parts.append(f"speed ×{self.scale:.4f} (frame-rate mismatch)")
        moved = [d for _, d in self.local if d]
        if moved:
            parts.append(f"{len(moved)} section(s) nudged locally")
        return f"{', '.join(parts)}; match {self.baseline:.0%} → {self.score:.0%}"


def _np():
    try:
        import numpy as np  # type: ignore[import-not-found]
    except ImportError as exc:  # pragma: no cover
        raise RuntimeError("Sync needs numpy: uv sync --project scripts/media --extra transcribe") from exc
    return np


def _activity(intervals: Sequence[Interval], n: int, scale: float = 1.0):
    np = _np()
    a = np.zeros(n, dtype=np.float32)
    for s, e in intervals:
        i, j = int(s * scale / 1000 / HOP_S), int(e * scale / 1000 / HOP_S)
        if j <= 0 or i >= n:
            continue  # entirely outside the timeline (negative indices would wrap around)
        i = max(0, i)
        a[i : min(n, max(j, i + 1))] = 1.0
    return a


def _xcorr(ref, sub, max_lag: int):
    """corr[k] = sum_i ref[i + k] * sub[i] for k in [-max_lag, max_lag]."""
    np = _np()
    n = len(ref) + len(sub)
    size = 1 << (n - 1).bit_length()
    c = np.fft.irfft(np.fft.rfft(ref, size) * np.conj(np.fft.rfft(sub, size)), size)
    lags = np.arange(-max_lag, max_lag + 1)
    return lags, c[lags % size]


def _overlap(ref, sub, lag: int) -> float:
    np = _np()
    if lag >= 0:
        r, s = ref[lag:], sub[: max(0, len(ref) - lag)]
    else:
        r, s = ref[: len(ref) + lag], sub[-lag:]
    m = min(len(r), len(s))
    return float(np.dot(r[:m], s[:m]))


def align(subtitle: Sequence[Interval], reference: Sequence[Interval], *, min_gain: float = 0.03) -> SyncResult:
    """Find the shift that puts subtitle speech on reference speech.

    Decisions use the reference centred on its mean, so time where the
    reference is talking but the subtitle is silent counts against a shift.
    Dense dialogue otherwise makes almost any shift look like a decent match.
    """
    np = _np()
    if not subtitle or not reference:
        return SyncResult(0, 1.0, 0.0, 0.0, False)
    end_ms = max(max(e for _, e in subtitle) * max(SCALES), max(e for _, e in reference)) + MAX_SHIFT_S * 1000
    n = int(end_ms / 1000 / HOP_S) + 1
    ref = _activity(reference, n)
    span_end = int(max(e for _, e in reference) / 1000 / HOP_S) + 1
    refc = ref.copy()
    refc[:span_end] -= float(ref[:span_end].mean())
    sub0 = _activity(subtitle, n)
    total = float(sub0.sum()) or 1.0
    baseline = _overlap(ref, sub0, 0) / total
    base_c = _overlap(refc, sub0, 0) / total
    max_lag = int(MAX_SHIFT_S / HOP_S)
    best = (base_c, 0, 1.0)
    for scale in SCALES:
        sub = _activity(subtitle, n, scale)
        lags, c = _xcorr(refc, sub, max_lag)
        k = int(np.argmax(c))
        sc = float(c[k]) / (float(sub.sum()) or 1.0)
        if sc > best[0] + 1e-6:
            best = (sc, int(lags[k]), scale)
    best_c, lag, scale = best
    if best_c < base_c + min_gain or (lag == 0 and scale == 1.0):
        return SyncResult(0, 1.0, baseline, baseline, False)

    # Local refinement around the global shift, window by window.
    local: list[tuple[int, int]] = []
    win_ms = int(WINDOW_S * 1000)
    last = max(e for _, e in subtitle)
    frames_total = 0.0
    hits = 0.0
    span = int(LOCAL_SHIFT_S / HOP_S)
    for w0 in range(0, last + 1, win_ms):
        part = [(s, e) for s, e in subtitle if w0 <= s < w0 + win_ms]
        if not part:
            continue
        sub = _activity(part, n, scale)
        frames = float(sub.sum())
        base_hit = _overlap(refc, sub, lag)
        best_d, best_hit = 0, base_hit
        for d in range(-span, span + 1):
            h = _overlap(refc, sub, lag + d)
            if h > best_hit:
                best_d, best_hit = d, h
        # Only move a window when it clearly helps and the window has enough speech.
        d = best_d if frames >= 150 and best_hit >= base_hit + 0.06 * frames else 0
        local.append((w0, int(round(d * HOP_S * 1000))))
        hits += _overlap(ref, sub, lag + d)
        frames_total += frames
    final = hits / (frames_total or 1.0)
    return SyncResult(int(round(lag * HOP_S * 1000)), scale, final, baseline, True, local)


def apply(segments: list[dict], result: SyncResult) -> list[dict]:
    """Return segments with corrected start_ms / end_ms (input is not modified)."""
    if not result.applied:
        return segments
    win_ms = int(WINDOW_S * 1000)
    extra = dict(result.local)
    out = []
    for seg in segments:
        s, e = seg.get("start_ms"), seg.get("end_ms")
        if s is None or e is None:
            out.append(dict(seg))
            continue
        d = extra.get((s // win_ms) * win_ms, 0)
        ns = int(round(s * result.scale)) + result.offset_ms + d
        ne = int(round(e * result.scale)) + result.offset_ms + d
        out.append({**seg, "start_ms": max(0, ns), "end_ms": max(1, ne)})
    return out


def reference_from_transcript(segments: Sequence[dict]) -> list[Interval]:
    return [(int(s["start_ms"]), int(s["end_ms"])) for s in segments if s.get("start_ms") is not None and s.get("end_ms") is not None]


def reference_from_audio(wav_path) -> list[Interval]:  # pragma: no cover - needs faster-whisper
    """Speech intervals from Silero VAD (bundled with faster-whisper)."""
    try:
        from faster_whisper.audio import decode_audio  # type: ignore[import-not-found]
        from faster_whisper.vad import VadOptions, get_speech_timestamps  # type: ignore[import-not-found]
    except ImportError as exc:
        raise RuntimeError("Sync without a transcript needs faster-whisper: uv sync --project scripts/media --extra transcribe") from exc
    audio = decode_audio(str(wav_path), sampling_rate=16000)
    stamps = get_speech_timestamps(audio, VadOptions(min_silence_duration_ms=300))
    return [(int(t["start"] / 16), int(t["end"] / 16)) for t in stamps]
