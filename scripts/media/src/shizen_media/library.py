"""The episode library the media server offers: one entry per media file under media/, with
the import bundle, browser-friendly video and lesson audio the pipeline made for it."""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass, field
from pathlib import Path

from .paths import Workspace
from .scan import MediaEntry, scan
from .transcribe import MODEL_SIZES

BROWSER_VIDEO = {".mp4", ".m4v", ".webm"}
MEDIA_TYPES = {"anime": "anime", "television": "tv", "movies": "movie", "youtube": "youtube", "podcasts": "podcast"}
FINGERPRINT_LINES = 8


@dataclass
class Episode:
    id: str
    title: str
    part_label: str | None
    media_type: str
    path: str  # repo-relative media file (shown only on this PC's terminal, never sent)
    bundle: Path | None
    video: Path | None
    audio: Path | None
    machine_transcript: bool = False
    lines: int = 0
    # start_ms of the first lines: lets the app recognise an episode it imported by hand before.
    fingerprint: list[int] = field(default_factory=list)
    updated: float = 0.0


def episode_id(rel_path: str) -> str:
    return hashlib.sha1(rel_path.lower().encode("utf-8")).hexdigest()[:16]


def _pretty(slug: str) -> str:
    words = re.split(r"[-_ ]+", slug.strip())
    return " ".join(w if w.isupper() or not w.isascii() else w.capitalize() for w in words if w)


_EP = re.compile(r"(?:^|[^a-z])(?:s(\d{1,2}))?\s*e(?:p(?:isode)?)?\.?\s*(\d{1,3})(?![0-9])", re.I)


def _part_from(text: str) -> str | None:
    m = _EP.search(text)
    if not m:
        m2 = re.search(r"(?:^| - )(\d{1,3})(?: |$|\[)", text)
        return f"Episode {int(m2.group(1))}" if m2 else None
    season, ep = m.group(1), int(m.group(2))
    return f"S{int(season)} E{ep}" if season else f"Episode {ep}"


def describe(rel_path: str) -> tuple[str, str | None, str]:
    """media/anime/polar-bear-cafe/ep2/x.mkv → ("Polar Bear Cafe", "Episode 2", "anime")."""
    parts = Path(rel_path).parts  # ("media", category, show?, …, file)
    category = parts[1] if len(parts) > 2 else ""
    media_type = MEDIA_TYPES.get(category, "other")
    stem = Path(rel_path).stem
    if len(parts) >= 4:  # media/<category>/<show>/…
        show = _pretty(parts[2])
        between = " ".join(parts[3:-1])
        part = _part_from(between) if between else None
        return show, part or _part_from(stem) or (stem if not between else _pretty(between)), media_type
    return stem, None, media_type


def _pick_bundle(bundles: list[Path]) -> Path | None:
    """Prefer a bundle made from real subtitles over a machine transcript; then the newest."""
    if not bundles:
        return None
    whisper = tuple(f".{m}.shizen.json" for m in MODEL_SIZES)
    real = [b for b in bundles if not b.name.endswith(whisper)]
    pool = real or bundles
    return max(pool, key=lambda b: b.stat().st_mtime)


_bundle_cache: dict[Path, tuple[float, dict]] = {}


def _bundle_summary(path: Path) -> dict | None:
    mtime = path.stat().st_mtime
    hit = _bundle_cache.get(path)
    if hit and hit[0] == mtime:
        return hit[1]
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None  # being written right now; try next time
    segs = data.get("segments") or []
    summary = {
        "machine": bool(data.get("machine_transcript")),
        "lines": len(segs),
        "fingerprint": [int(s.get("start_ms") or 0) for s in segs[:FINGERPRINT_LINES]],
    }
    _bundle_cache[path] = (mtime, summary)
    return summary


def build_library(ws: Workspace, entries: list[MediaEntry] | None = None) -> list[Episode]:
    if entries is None:
        entries, _ = scan(ws)
    out: list[Episode] = []
    for e in entries:
        media = ws.root / e.path
        bundle = _pick_bundle([ws.root / b for b in e.bundles])
        proxies = [ws.root / p for p in e.proxies if p.endswith(".mp4")]
        video = max(proxies, key=lambda p: p.stat().st_mtime) if proxies else (media if e.kind == "video" and media.suffix.lower() in BROWSER_VIDEO else None)
        pack_dir = ws.audio_packs / Path(e.path).parent.relative_to("media")
        packs = sorted(pack_dir.glob(f"{_glob_escape(media.stem)}.*.m4a")) if pack_dir.is_dir() else []
        audio = max(packs, key=lambda p: p.stat().st_mtime) if packs else (media if e.kind == "audio" else None)
        title, part, media_type = describe(e.path)
        summary = _bundle_summary(bundle) if bundle else None
        files = [p for p in (bundle, video, audio) if p]
        out.append(
            Episode(
                id=episode_id(e.path),
                title=title,
                part_label=part,
                media_type=media_type if e.kind == "video" else ("podcast" if media_type == "other" else media_type),
                path=e.path,
                bundle=bundle if summary else None,
                video=video,
                audio=audio,
                machine_transcript=bool(summary and summary["machine"]),
                lines=summary["lines"] if summary else 0,
                fingerprint=summary["fingerprint"] if summary else [],
                updated=max((p.stat().st_mtime for p in files), default=0.0),
            )
        )
    out.sort(key=lambda ep: (ep.title.lower(), ep.part_label or ""))
    return out


def _glob_escape(text: str) -> str:
    return re.sub(r"([\[\]*?])", r"[\1]", text)
