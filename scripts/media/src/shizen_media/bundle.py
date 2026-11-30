"""SHIZEN media import bundle (`*.shizen.json`), read by engine/src/media/bundle.ts."""

from __future__ import annotations

import json
from pathlib import Path

from . import __version__

BUNDLE_KIND = "shizen-media-bundle"
BUNDLE_VERSION = 1
FORMATS = {"srt", "vtt", "ass", "txt", "whisper"}


def build_bundle(
    segments: list[dict],
    *,
    source_file: str,
    source_format: str,
    tokenizer: str | None,
    machine_transcript: bool = False,
    translation: dict | None = None,
    dictionary: dict | None = None,
) -> dict:
    """`translation`: {"language", "source": "embedded"|"file", "label"} when segments carry one."""
    if source_format not in FORMATS:
        raise ValueError(f"unknown format {source_format}")
    return {
        "kind": BUNDLE_KIND,
        "version": BUNDLE_VERSION,
        "generator": f"shizen-media {__version__}",
        "tokenizer": tokenizer,
        # File name only: local paths never leave this PC.
        "source": {"file": Path(source_file).name, "format": source_format},
        "machine_transcript": machine_transcript or source_format == "whisper",
        "translation": translation,
        # Attribution for token `gloss` meanings (JMdict, CC BY-SA 4.0); the app shows it.
        "dictionary": dictionary,
        "segments": [
            {
                "idx": i,
                "start_ms": s.get("start_ms"),
                "end_ms": s.get("end_ms"),
                "text": s["text"],
                "speaker": s.get("speaker"),
                "tokens": s.get("tokens"),
                **({"translation": s.get("translation")} if translation else {}),
            }
            for i, s in enumerate(segments)
        ],
    }


def write_bundle(bundle: dict, out_dir: Path, stem: str) -> Path:
    out = out_dir / f"{stem}.shizen.json"
    out.write_text(json.dumps(bundle, ensure_ascii=False, indent=1), encoding="utf-8")
    return out
