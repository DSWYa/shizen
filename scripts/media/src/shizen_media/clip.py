"""Cut a short clip with FFmpeg into generated/clips/, cached by content hash. Only runs on demand."""

from __future__ import annotations

import hashlib
import shutil
import subprocess
from pathlib import Path

from .paths import Workspace
from .subtitles import parse_timestamp

MAX_CLIP_S = 30.0
MIN_CLIP_S = 0.5


class ClipError(RuntimeError):
    pass


def parse_time(value: str) -> float:
    """Seconds ("12.5") or a timestamp ("1:02.5", "00:01:02,500") → seconds."""
    try:
        return float(value)
    except ValueError:
        ms = parse_timestamp(value)
        if ms is None:
            raise ClipError(f"Not a time: {value!r} (use seconds or hh:mm:ss.mmm)") from None
        return ms / 1000


def clip_key(media: Path, start: float, end: float, audio_only: bool) -> str:
    st = media.stat()
    h = hashlib.sha256(f"{media.name}|{st.st_size}|{st.st_mtime_ns}|{start:.3f}|{end:.3f}|{audio_only}|v1".encode())
    return h.hexdigest()[:16]


def make_clip(
    ws: Workspace, media: Path, start: float, end: float, *, audio_only: bool = False, ffmpeg: str | None = None
) -> tuple[Path, bool]:
    """Return (clip path, was_cached)."""
    duration = end - start
    if start < 0 or duration < MIN_CLIP_S:
        raise ClipError("End must be after start (minimum 0.5 s).")
    if duration > MAX_CLIP_S:
        raise ClipError(f"Clips are limited to {MAX_CLIP_S:.0f} s; SHIZEN uses 3–10 s learning clips.")
    exe = ffmpeg or shutil.which("ffmpeg")
    if not exe:
        raise ClipError("FFmpeg not found on PATH.")
    out_dir = ws.mirror(ws.clips, media)
    out = out_dir / f"{media.stem}.{clip_key(media, start, end, audio_only)}.{'m4a' if audio_only else 'mp4'}"
    if out.exists() and out.stat().st_size > 0:
        return out, True
    tmp = out.with_name(out.stem + ".part" + out.suffix)
    cmd = [exe, "-hide_banner", "-loglevel", "error", "-y", "-ss", f"{start:.3f}", "-i", str(media), "-t", f"{duration:.3f}"]
    if audio_only:
        cmd += ["-vn", "-c:a", "aac", "-b:a", "128k"]
    else:
        cmd += ["-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k"]
    cmd += ["-movflags", "+faststart", str(tmp)]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        tmp.unlink(missing_ok=True)
        raise ClipError(f"FFmpeg failed: {proc.stderr.strip()[-500:]}")
    tmp.replace(out)
    return out, False


def make_proxy(
    ws: Workspace, media: Path, *, height: int = 480, audio_index: int = 0, ffmpeg: str | None = None
) -> tuple[Path, bool]:
    """A browser-friendly copy (H.264/AAC MP4, small) of a whole episode.

    Many downloads use HEVC/x265 or FLAC audio that browsers can't play. The
    proxy keeps the same timeline, so transcript timestamps still line up.
    Returns (path, was_cached).
    """
    exe = ffmpeg or shutil.which("ffmpeg")
    if not exe:
        raise ClipError("FFmpeg not found on PATH.")
    st = media.stat()
    key = hashlib.sha256(f"{media.name}|{st.st_size}|{st.st_mtime_ns}|{height}|a{audio_index}|proxy-v1".encode()).hexdigest()[:12]
    out = ws.mirror(ws.proxies, media) / f"{media.stem}.{key}.mp4"
    if out.exists() and out.stat().st_size > 0:
        return out, True
    tmp = out.with_name(out.stem + ".part.mp4")
    cmd = [
        exe, "-hide_banner", "-loglevel", "error", "-y", "-i", str(media),
        "-map", "0:v:0", "-map", f"0:a:{audio_index}?",
        "-vf", f"scale=-2:'min({height},ih)'",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "26", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "96k", "-ac", "2",
        "-sn", "-movflags", "+faststart", str(tmp),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        tmp.unlink(missing_ok=True)
        raise ClipError(f"FFmpeg failed: {proc.stderr.strip()[-500:]}")
    tmp.replace(out)
    return out, False
