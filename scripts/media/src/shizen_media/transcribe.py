"""Speech-to-text with faster-whisper. Output is a MACHINE transcript and may contain errors.

Whisper can mishear, drop lines and occasionally "hallucinate" text that was
never said (especially over music or silence). Bundles made from it are
flagged `machine_transcript: true` and the app labels them so.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Callable

from .paths import Workspace
from .subtitles import to_srt

MODEL_SIZES = ("tiny", "base", "small", "medium", "large-v3", "large-v3-turbo")

ModelFactory = Callable[..., Any]


class WhisperUnavailable(RuntimeError):
    pass


def _default_factory(model_size: str, device: str, compute_type: str) -> Any:  # pragma: no cover - needs the model
    try:
        from faster_whisper import WhisperModel  # type: ignore[import-not-found]
    except ImportError as exc:
        raise WhisperUnavailable(
            "faster-whisper is not installed. Run: uv sync --project scripts/media --extra transcribe"
        ) from exc
    # First use downloads the model from Hugging Face into the local cache
    # (tiny ≈ 75 MB, small ≈ 460 MB, large-v3 ≈ 3 GB).
    return WhisperModel(model_size, device=device, compute_type=compute_type)


def transcribe_file(
    ws: Workspace,
    media_path: Path,
    *,
    model_size: str = "small",
    device: str = "cpu",
    compute_type: str = "int8",
    beam_size: int = 5,
    vad: bool = True,
    model_factory: ModelFactory | None = None,
    audio_path: Path | None = None,
) -> tuple[Path, Path]:
    """Transcribe Japanese speech. Returns (srt_path, json_path) in generated/transcripts/."""
    model = (model_factory or _default_factory)(model_size, device, compute_type)
    seg_iter, info = model.transcribe(
        str(audio_path or media_path), language="ja", beam_size=beam_size, vad_filter=vad, condition_on_previous_text=False
    )
    segments = []
    for s in seg_iter:
        text = (s.text or "").strip()
        if not text:
            continue
        segments.append(
            {
                "start_ms": int(round(s.start * 1000)),
                "end_ms": int(round(s.end * 1000)),
                "text": text,
                "avg_logprob": getattr(s, "avg_logprob", None),
                "no_speech_prob": getattr(s, "no_speech_prob", None),
            }
        )
    out_dir = ws.mirror(ws.transcripts, media_path)
    stem = f"{media_path.stem}.{model_size}"
    srt_path = out_dir / f"{stem}.srt"
    json_path = out_dir / f"{stem}.json"
    srt_path.write_text(to_srt(segments), encoding="utf-8")
    json_path.write_text(
        json.dumps(
            {
                "kind": "shizen-whisper-transcript",
                "machine_transcript": True,
                "source_file": media_path.name,
                "model": model_size,
                "language": getattr(info, "language", "ja"),
                "duration_s": getattr(info, "duration", None),
                "segments": segments,
            },
            ensure_ascii=False,
            indent=1,
        ),
        encoding="utf-8",
    )
    return srt_path, json_path


def load_whisper_json(path: Path) -> tuple[list[dict], str]:
    """Read a transcript JSON written by `transcribe` → (segments, source file name)."""
    data = json.loads(path.read_text(encoding="utf-8"))
    if data.get("kind") != "shizen-whisper-transcript":
        raise ValueError(f"{path.name} is not a shizen-media transcript JSON")
    segs = [
        {"idx": i, "start_ms": s["start_ms"], "end_ms": s["end_ms"], "text": s["text"], "speaker": None}
        for i, s in enumerate(data["segments"])
    ]
    return segs, data.get("source_file", path.name)
