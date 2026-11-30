"""Pick the Japanese audio track. Many anime releases are dual-audio with the English dub first."""

from __future__ import annotations

import hashlib
import json
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path

from .clip import ClipError
from .paths import Workspace

JA_LANGS = {"jpn", "ja", "jap", "japanese"}


@dataclass(frozen=True)
class AudioTrack:
    index: int  # position among the audio streams (ffmpeg's 0:a:N)
    language: str | None
    title: str | None

    @property
    def is_japanese(self) -> bool:
        if (self.language or "").lower() in JA_LANGS:
            return True
        t = (self.title or "").lower()
        return "japan" in t or "jpn" in t or "日本語" in t


def audio_tracks(media: Path, ffprobe: str | None = None) -> list[AudioTrack]:
    exe = ffprobe or shutil.which("ffprobe")
    if not exe:
        raise ClipError("ffprobe not found on PATH (it ships with FFmpeg).")
    proc = subprocess.run(
        [exe, "-v", "error", "-select_streams", "a", "-show_entries", "stream=index:stream_tags=language,title", "-of", "json", str(media)],
        capture_output=True, text=True, encoding="utf-8", errors="replace",
    )
    if proc.returncode != 0:
        raise ClipError(f"ffprobe couldn't read {media.name}: {proc.stderr.strip()[-300:]}")
    streams = json.loads(proc.stdout or "{}").get("streams", [])
    return [AudioTrack(i, (s.get("tags") or {}).get("language"), (s.get("tags") or {}).get("title")) for i, s in enumerate(streams)]


def choose_japanese(tracks: list[AudioTrack]) -> tuple[int, str]:
    """(audio index, human note). Raises when the file plainly has no Japanese track."""
    if not tracks:
        raise ClipError("The file has no audio track.")
    ja = [t for t in tracks if t.is_japanese]
    if ja:
        t = ja[0]
        return t.index, f"Japanese audio track {t.index + 1} of {len(tracks)}"
    tagged = [t for t in tracks if t.language and t.language.lower() not in {"und", ""}]
    if len(tracks) == 1 and not tagged:
        return 0, "only audio track (untagged; assumed Japanese)"
    if len(tagged) == len(tracks):
        langs = ", ".join(t.language or "?" for t in tracks)
        raise ClipError(f"No Japanese audio track (found: {langs}). Use a release with Japanese audio.")
    return 0, f"first of {len(tracks)} audio tracks (none tagged Japanese; check the transcript)"


def extract_audio(ws: Workspace, media: Path, index: int, ffmpeg: str | None = None) -> Path:
    """16 kHz mono WAV of one audio track for speech recognition, cached in generated/audio/."""
    exe = ffmpeg or shutil.which("ffmpeg")
    if not exe:
        raise ClipError("FFmpeg not found on PATH.")
    st = media.stat()
    key = hashlib.sha256(f"{media.name}|{st.st_size}|{st.st_mtime_ns}|a{index}|wav16k-v1".encode()).hexdigest()[:12]
    out = ws.mirror(ws.audio, media) / f"{media.stem}.{key}.wav"
    if out.exists() and out.stat().st_size > 0:
        return out
    tmp = out.with_name(out.stem + ".part.wav")
    cmd = [exe, "-hide_banner", "-loglevel", "error", "-y", "-i", str(media), "-map", f"0:a:{index}",
           "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", str(tmp)]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        tmp.unlink(missing_ok=True)
        raise ClipError(f"FFmpeg failed: {proc.stderr.strip()[-500:]}")
    tmp.replace(out)
    return out


def make_audio_pack(ws: Workspace, media: Path, index: int, *, bitrate: str = "48k", ffmpeg: str | None = None) -> tuple[Path, bool]:
    """A small mono AAC file of the Japanese track (about 9 MB per 24-minute episode).

    The app stores it on the device so lessons and reviews can play real lines
    without reopening the video. Same timeline as the episode. Returns (path, was_cached).
    """
    exe = ffmpeg or shutil.which("ffmpeg")
    if not exe:
        raise ClipError("FFmpeg not found on PATH.")
    st = media.stat()
    key = hashlib.sha256(f"{media.name}|{st.st_size}|{st.st_mtime_ns}|a{index}|{bitrate}|pack-v1".encode()).hexdigest()[:12]
    out = ws.mirror(ws.audio_packs, media) / f"{media.stem}.{key}.m4a"
    if out.exists() and out.stat().st_size > 0:
        return out, True
    tmp = out.with_name(out.stem + ".part.m4a")
    cmd = [exe, "-hide_banner", "-loglevel", "error", "-y", "-i", str(media), "-map", f"0:a:{index}", "-vn",
           "-ac", "1", "-c:a", "aac", "-b:a", bitrate, "-movflags", "+faststart", str(tmp)]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        tmp.unlink(missing_ok=True)
        raise ClipError(f"FFmpeg failed: {proc.stderr.strip()[-500:]}")
    tmp.replace(out)
    return out, False
