"""List media files under media/ and the subtitle / transcript / bundle files that belong to them."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

from .paths import Workspace

VIDEO_EXTS = {".mkv", ".mp4", ".m4v", ".webm", ".mov", ".avi"}
AUDIO_EXTS = {".mp3", ".m4a", ".aac", ".flac", ".ogg", ".opus", ".wav"}
SUBTITLE_EXTS = {".srt", ".vtt", ".ass", ".ssa", ".txt"}


@dataclass
class MediaEntry:
    path: str
    kind: str  # "video" | "audio"
    size_bytes: int
    subtitles: list[str] = field(default_factory=list)
    transcripts: list[str] = field(default_factory=list)
    bundles: list[str] = field(default_factory=list)


def _belongs(candidate: Path, stem: str) -> bool:
    """episode01.mkv ↔ episode01.srt, episode01.ja.srt, episode01_jp.ass, episode01.small.json …"""
    name = candidate.name
    return name.startswith(stem) and (len(name) == len(stem) or name[len(stem)] in "._- ")


def scan(ws: Workspace) -> tuple[list[MediaEntry], list[str]]:
    """Return (media entries, orphan subtitle files without a matching media file)."""
    if not ws.media.is_dir():
        return [], []
    files = sorted(p for p in ws.media.rglob("*") if p.is_file())
    subs = [p for p in files if p.suffix.lower() in SUBTITLE_EXTS and p.name.lower() != "readme.md"]
    generated = sorted(ws.generated.rglob("*")) if ws.generated.is_dir() else []
    entries: list[MediaEntry] = []
    claimed: set[Path] = set()
    for p in files:
        ext = p.suffix.lower()
        if ext not in VIDEO_EXTS | AUDIO_EXTS:
            continue
        stem = p.stem
        own_subs = [s for s in subs if s.parent == p.parent and _belongs(s, stem)]
        claimed.update(own_subs)
        entries.append(
            MediaEntry(
                path=ws.rel(p),
                kind="video" if ext in VIDEO_EXTS else "audio",
                size_bytes=p.stat().st_size,
                subtitles=[ws.rel(s) for s in own_subs],
                transcripts=[ws.rel(g) for g in generated if g.parent == ws.transcripts and _belongs(g, stem)],
                bundles=[ws.rel(g) for g in generated if g.parent == ws.bundles and _belongs(g, stem)],
            )
        )
    orphans = [ws.rel(s) for s in subs if s not in claimed]
    return entries, orphans
