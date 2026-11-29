"""`shizen-media` command line. Run from anywhere inside the repo:

    uv run --project scripts/media shizen-media scan
"""

from __future__ import annotations

import argparse
import json
import sys
from dataclasses import asdict
from pathlib import Path

from . import __version__
from .bundle import build_bundle, write_bundle
from .clip import ClipError, make_clip, make_proxy, parse_time
from .paths import PathError, Workspace, find_repo_root
from .scan import scan
from .subtitles import parse_subtitles
from .tokens import SPLIT_MODES, SudachiUnavailable, sudachi_tokenizer, tokenize_segments
from .transcribe import MODEL_SIZES, WhisperUnavailable, load_whisper_json, transcribe_file


def _cmd_scan(ws: Workspace, args: argparse.Namespace) -> int:
    entries, orphans = scan(ws)
    if args.json:
        print(json.dumps({"media": [asdict(e) for e in entries], "orphan_subtitles": orphans}, ensure_ascii=False, indent=2))
        return 0
    if not entries and not orphans:
        print("No media found under media/. Put files you own there (see media/README.md).")
        return 0
    for e in entries:
        print(f"{e.path}  [{e.kind}, {e.size_bytes / 1e6:.1f} MB]")
        for label, items in (("subtitles", e.subtitles), ("transcripts", e.transcripts), ("bundles", e.bundles)):
            for item in items:
                print(f"    {label[:-1]}: {item}")
        if not e.subtitles and not e.transcripts:
            print("    (no subtitles; `shizen-media transcribe` can make a machine transcript)")
    for o in orphans:
        print(f"{o}  [subtitle without a matching media file]")
    return 0


def _cmd_transcribe(ws: Workspace, args: argparse.Namespace) -> int:
    media = ws.resolve_input(args.file)
    print(f"Transcribing {ws.rel(media)} with faster-whisper '{args.model}' on {args.device} ({args.compute_type})…")
    print("Note: the first run downloads the model. Machine transcripts can contain errors.", file=sys.stderr)
    srt, js = transcribe_file(
        ws, media, model_size=args.model, device=args.device, compute_type=args.compute_type,
        beam_size=args.beam_size, vad=not args.no_vad,
    )
    print(f"Wrote {ws.rel(srt)}\nWrote {ws.rel(js)}")
    return 0


def _cmd_tokenize(ws: Workspace, args: argparse.Namespace) -> int:
    src = ws.resolve_input(args.file, allow_generated=True)
    machine = False
    if src.suffix.lower() == ".json":
        segments, source_name = load_whisper_json(src)
        fmt, machine = "whisper", True
    else:
        segments, fmt = parse_subtitles(src.read_text(encoding="utf-8-sig", errors="replace"), src.name)
        source_name = src.name
    tokenizer_name = None
    if not args.no_sudachi:
        tokenize, tokenizer_name = sudachi_tokenizer(args.mode, args.dict)
        segments = tokenize_segments(segments, tokenize)
    bundle = build_bundle(segments, source_file=source_name, source_format=fmt, tokenizer=tokenizer_name, machine_transcript=machine)
    out = write_bundle(bundle, ws.output_dir(ws.bundles), Path(source_name).stem if fmt != "whisper" else src.stem)
    print(f"Wrote {ws.rel(out)} ({len(segments)} segments, {tokenizer_name or 'untokenized: the app links in-browser'})")
    print("Import it in SHIZEN: Media → Add media → choose this .shizen.json file.")
    return 0


def _cmd_clip(ws: Workspace, args: argparse.Namespace) -> int:
    media = ws.resolve_input(args.file)
    out, cached = make_clip(ws, media, parse_time(args.start), parse_time(args.end), audio_only=args.audio_only)
    print(f"{'Cached' if cached else 'Wrote'} {ws.rel(out)}")
    return 0


def _cmd_proxy(ws: Workspace, args: argparse.Namespace) -> int:
    media = ws.resolve_input(args.file)
    out, cached = make_proxy(ws, media, height=args.height)
    print(f"{'Cached' if cached else 'Wrote'} {ws.rel(out)}")
    print("In SHIZEN, attach this .mp4 to the episode (Media → the episode → attach video).")
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="shizen-media", description="SHIZEN local media pipeline (reads media/, writes generated/).")
    p.add_argument("--version", action="version", version=f"shizen-media {__version__}")
    p.add_argument("--root", type=Path, help="repo root (default: found from the current directory)")
    sub = p.add_subparsers(dest="command", required=True)

    s = sub.add_parser("scan", help="list media files and matching subtitles")
    s.add_argument("--json", action="store_true", help="machine-readable output")
    s.set_defaults(func=_cmd_scan)

    t = sub.add_parser("transcribe", help="faster-whisper → SRT + JSON in generated/transcripts/")
    t.add_argument("file")
    t.add_argument("--model", default="small", choices=MODEL_SIZES, help="model size (default: small; CPU-friendly)")
    t.add_argument("--device", default="cpu", choices=("cpu", "cuda", "auto"), help="cuda needs an NVIDIA GPU + CUDA libs")
    t.add_argument("--compute-type", default="int8", help="int8 (CPU default), float16 (GPU), int8_float16 …")
    t.add_argument("--beam-size", type=int, default=5)
    t.add_argument("--no-vad", action="store_true", help="disable the voice-activity filter")
    t.set_defaults(func=_cmd_transcribe)

    k = sub.add_parser("tokenize", help="subtitle / transcript JSON → .shizen.json import bundle (SudachiPy)")
    k.add_argument("file")
    k.add_argument("--mode", default="C", choices=SPLIT_MODES, help="Sudachi split mode (C = longest units)")
    k.add_argument("--dict", default="core", help="Sudachi dictionary (core needs sudachidict-core)")
    k.add_argument("--no-sudachi", action="store_true", help="write the bundle without tokens")
    k.set_defaults(func=_cmd_tokenize)

    c = sub.add_parser("clip", help="cut a short clip into generated/clips/ (cached)")
    c.add_argument("file")
    c.add_argument("--start", required=True, help="seconds or hh:mm:ss.mmm")
    c.add_argument("--end", required=True, help="seconds or hh:mm:ss.mmm")
    c.add_argument("--audio-only", action="store_true", help="write .m4a audio instead of .mp4")
    c.set_defaults(func=_cmd_clip)

    x = sub.add_parser("proxy", help="browser-friendly H.264/AAC copy of a whole episode into generated/proxies/")
    x.add_argument("file")
    x.add_argument("--height", type=int, default=480, help="max video height (default 480)")
    x.set_defaults(func=_cmd_proxy)
    return p


def main(argv: list[str] | None = None) -> int:
    for stream in (sys.stdout, sys.stderr):  # Japanese file names on Windows code pages
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")
    args = build_parser().parse_args(argv)
    try:
        ws = Workspace((args.root or find_repo_root()).resolve())
        return args.func(ws, args)
    except (PathError, ClipError, SudachiUnavailable, WhisperUnavailable, ValueError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
