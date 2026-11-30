"""Line translations from English subtitles that come with the learner's own release.

A release often carries English subtitles (embedded text tracks, or an .en.srt
beside the file). They were made for the same video, so each Japanese line can
take the English cue(s) that play at the same time. Subtitles are adapted for
reading speed and tone, so they are a guide to meaning, not a literal gloss.
The app labels them that way.

Image-based tracks (PGS, DVD/VobSub) can't be used without OCR and are skipped.
"""

from __future__ import annotations

import json
import re
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path

from .clip import ClipError
from .subtitles import parse_ass, parse_subtitles

TEXT_CODECS = {"ass", "ssa", "subrip", "srt", "webvtt", "mov_text", "text"}
EN_LANGS = {"eng", "en", "english"}
EN_FILE_TAGS = (".en.", ".eng.", "_en.", "-en.", ".english.")
# Song karaoke, signs, logos and title cards are not dialogue.
NON_DIALOGUE_STYLE = re.compile(r"(^|[\s_\-])(op|ed)([\s_\-\d]|$)|sign|logo|song|kara|eyecatch|title|insert|lyric|credit|staff|note", re.I)
NON_DIALOGUE_TRACK = re.compile(r"sign|song|forced|commentary", re.I)


@dataclass(frozen=True)
class SubTrack:
    index: int  # among subtitle streams (ffmpeg 0:s:N)
    codec: str
    language: str | None
    title: str | None


def subtitle_tracks(media: Path, ffprobe: str | None = None) -> list[SubTrack]:
    exe = ffprobe or shutil.which("ffprobe")
    if not exe:
        raise ClipError("ffprobe not found on PATH (it ships with FFmpeg).")
    proc = subprocess.run(
        [exe, "-v", "error", "-select_streams", "s", "-show_entries", "stream=codec_name:stream_tags=language,title", "-of", "json", str(media)],
        capture_output=True, text=True, encoding="utf-8", errors="replace",
    )
    if proc.returncode != 0:
        raise ClipError(f"ffprobe couldn't read {media.name}: {proc.stderr.strip()[-300:]}")
    streams = json.loads(proc.stdout or "{}").get("streams", [])
    return [SubTrack(i, s.get("codec_name") or "", (s.get("tags") or {}).get("language"), (s.get("tags") or {}).get("title")) for i, s in enumerate(streams)]


def looks_english(text: str) -> bool:
    letters = [c for c in text[:20000] if c.isalpha()]
    return bool(letters) and sum(1 for c in letters if c.isascii()) / len(letters) > 0.8


def _track_rank(t: SubTrack) -> int:
    title = (t.title or "").lower()
    rank = 0
    if (t.language or "").lower() in EN_LANGS:
        rank += 2
    if "dialog" in title or "full" in title:
        rank += 2
    if NON_DIALOGUE_TRACK.search(title):
        rank -= 10
    return rank


def extract_track_text(media: Path, index: int, ffmpeg: str | None = None) -> str:
    exe = ffmpeg or shutil.which("ffmpeg")
    if not exe:
        raise ClipError("FFmpeg not found on PATH.")
    proc = subprocess.run(
        [exe, "-v", "error", "-i", str(media), "-map", f"0:s:{index}", "-f", "ass", "-"],
        capture_output=True, text=True, encoding="utf-8", errors="replace",
    )
    if proc.returncode != 0:
        raise ClipError(f"FFmpeg couldn't read subtitle track {index + 1}: {proc.stderr.strip()[-300:]}")
    return proc.stdout


def _dialogue_style(style: str) -> bool:
    return not NON_DIALOGUE_STYLE.search(style)


def _ass_style_filter(text: str):
    """Dialogue styles only. Fansubs give each typeset sign its own one-off style
    ("Tuna", "pencafe"), so styles used fewer than 5 times are dropped as well."""
    counts: dict[str, int] = {}
    for m in re.finditer(r"^Dialogue:\s*[^,]*,[^,]*,[^,]*,([^,]*),", text, flags=re.M):
        counts[m.group(1).strip()] = counts.get(m.group(1).strip(), 0) + 1
    return lambda style: _dialogue_style(style) and counts.get(style, 0) >= 5


def find_english(media: Path, sidecars: list[Path]) -> tuple[list[dict], str, str] | None:
    """(segments, source kind 'file'|'embedded', label) for the best English subtitles, or None."""
    for p in sidecars:
        if any(t in p.name.lower() for t in EN_FILE_TAGS) or looks_english(p.read_text(encoding="utf-8-sig", errors="replace")):
            text = p.read_text(encoding="utf-8-sig", errors="replace")
            if p.suffix.lower() in (".ass", ".ssa"):
                segs = parse_ass(text, keep_style=_ass_style_filter(text))
            else:
                segs, _ = parse_subtitles(text, p.name)
            if segs:
                return segs, "file", p.name
    tracks = [t for t in subtitle_tracks(media) if t.codec in TEXT_CODECS]
    for t in sorted(tracks, key=_track_rank, reverse=True):
        if _track_rank(t) < 0:
            continue
        text = extract_track_text(media, t.index)
        segs = parse_ass(text, keep_style=_ass_style_filter(text))
        if segs and looks_english(" ".join(s["text"] for s in segs)):
            label = t.title or f"subtitle track {t.index + 1}"
            return segs, "embedded", label
    return None


def attach_translations(japanese: list[dict], english: list[dict]) -> int:
    """Give each Japanese segment the English cue(s) that play during it. Returns how many got one.

    An English cue belongs to a Japanese line when most of the cue falls inside
    the line, or when the line falls mostly inside the cue (one long English cue
    over two short Japanese lines).
    """
    en = sorted((e for e in english if e.get("start_ms") is not None and e.get("end_ms") is not None), key=lambda e: e["start_ms"])
    hits = 0
    for seg in japanese:
        s, e = seg.get("start_ms"), seg.get("end_ms")
        if s is None or e is None or e <= s:
            seg["translation"] = None
            continue
        parts = []
        for c in en:
            if c["start_ms"] >= e:
                break
            ov = min(e, c["end_ms"]) - max(s, c["start_ms"])
            if ov <= 0:
                continue
            dur_c = max(1, c["end_ms"] - c["start_ms"])
            if ov / dur_c >= 0.5 or ov / (e - s) >= 0.6:
                parts.append(c["text"].replace("\n", " ").strip())
        text = " ".join(dict.fromkeys(p for p in parts if p))
        seg["translation"] = text or None
        hits += bool(text)
    return hits
