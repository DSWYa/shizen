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
from .audio import audio_tracks, choose_japanese, extract_audio, make_audio_pack
from .bundle import build_bundle, write_bundle
from .clip import ClipError, make_clip, make_proxy, parse_time
from .paths import PathError, Workspace, find_repo_root
from .scan import scan
from .dictionary import DictionaryUnavailable, add_glosses, open_dictionary
from .translate import attach_translations, find_english
from . import sync as subsync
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
        for label, items in (("subtitles", e.subtitles), ("transcripts", e.transcripts), ("bundles", e.bundles), ("proxies", e.proxies)):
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
    idx, note = choose_japanese(audio_tracks(media))
    print(f"Audio: {note}")
    srt, js = transcribe_file(
        ws, media, audio_path=extract_audio(ws, media, idx), model_size=args.model, device=args.device, compute_type=args.compute_type,
        beam_size=args.beam_size, vad=not args.no_vad,
    )
    print(f"Wrote {ws.rel(srt)}\nWrote {ws.rel(js)}")
    return 0


def _cmd_tokenize(ws: Workspace, args: argparse.Namespace) -> int:
    src = ws.resolve_input(args.file, allow_generated=True)
    out, n, tokenizer_name = _tokenize_to_bundle(ws, src, mode=args.mode, dict_name=args.dict, sudachi=not args.no_sudachi)
    print(f"Wrote {ws.rel(out)} ({n} segments, {tokenizer_name or 'untokenized: the app links in-browser'})")
    print("Import it in SHIZEN: Media → Add media → choose this .shizen.json file.")
    return 0


def _tokenize_to_bundle(
    ws: Workspace, src: Path, *, mode: str = "C", dict_name: str = "core", sudachi: bool = True, retime=None,
    english: tuple[list[dict], str, str] | None = None,
    dictionary: bool = True,
) -> tuple[Path, int, str | None]:
    machine = False
    if src.suffix.lower() == ".json":
        segments, source_name = load_whisper_json(src)
        fmt, machine = "whisper", True
    else:
        segments, fmt = parse_subtitles(src.read_text(encoding="utf-8-sig", errors="replace"), src.name)
        source_name = src.name
    if retime is not None:
        segments = retime(segments)
    translation = None
    if english is not None:
        en_segments, kind, label = english
        hits = attach_translations(segments, en_segments)
        if hits:
            translation = {"language": "en", "source": kind, "label": label}
            print(f"    translations: {hits} of {len(segments)} lines from English subtitles ({label})")
    tokenizer_name = None
    if sudachi:
        tokenize, tokenizer_name = sudachi_tokenizer(mode, dict_name)
        segments = tokenize_segments(segments, tokenize)
    attribution = None
    if dictionary and tokenizer_name:
        try:
            jm = open_dictionary(ws)
            hits = add_glosses(segments, jm)
            attribution = jm.attribution
            print(f"    dictionary: meanings for {hits} words (JMdict {attribution['version']}, CC BY-SA 4.0)")
        except DictionaryUnavailable as exc:
            print(f"    dictionary: skipped ({exc})")
    bundle = build_bundle(
        segments, source_file=source_name, source_format=fmt, tokenizer=tokenizer_name, machine_transcript=machine, translation=translation,
        dictionary=attribution,
    )
    out = write_bundle(bundle, ws.mirror(ws.bundles, src), Path(source_name).stem if fmt != "whisper" else src.stem)
    return out, len(segments), tokenizer_name


_JA_TAGS = (".ja.", ".jp.", ".jpn.", "_ja.", "_jp.", "-ja.", "-jp.", ".japanese.")


def _looks_japanese(path: Path) -> bool:
    """True when most letters in the file are kana or kanji (an English .srt beside the episode is not)."""
    text = path.read_text(encoding="utf-8-sig", errors="replace")[:20000]
    letters = [c for c in text if c.isalpha()]
    if not letters:
        return False
    ja = sum(1 for c in letters if "぀" <= c <= "ヿ" or "一" <= c <= "鿿")
    return ja / len(letters) > 0.3


def _pick_subtitle(ws: Workspace, subs: list[str]) -> Path | None:
    paths = [ws.root / s for s in subs]
    tagged = [p for p in paths if any(t in p.name.lower() for t in _JA_TAGS)]
    for p in tagged + [p for p in paths if p not in tagged]:
        if p.suffix.lower() != ".txt" and _looks_japanese(p):
            return p
    return None


def _sync_subtitle_segments(ws: Workspace, media: Path, segments: list[dict], japanese_audio, what: str):
    """Retime subtitle segments to this release against voice activity in its Japanese audio."""
    reference = subsync.reference_from_audio(extract_audio(ws, media, japanese_audio()))
    spans = [(s["start_ms"], s["end_ms"]) for s in segments if s.get("start_ms") is not None and s.get("end_ms") is not None]
    result = subsync.align(spans, reference)
    print(f"    sync ({what}): {result.describe()}")
    if result.score < 0.6:
        print("    warning: weak match. This subtitle may be for a different cut; spot-check a clip.", file=sys.stderr)
    return (lambda segs: subsync.apply(segs, result)) if result.applied else None


def _sync_subtitle(ws: Workspace, media: Path, sub: Path, japanese_audio):
    segments, _fmt = parse_subtitles(sub.read_text(encoding="utf-8-sig", errors="replace"), sub.name)
    return _sync_subtitle_segments(ws, media, segments, japanese_audio, "Japanese subtitles")


def _cmd_process(ws: Workspace, args: argparse.Namespace) -> int:
    """Everything an episode needs before import, skipping work that is already done."""
    entries, _ = scan(ws)
    if args.paths:
        wanted = [(ws.root / p).resolve() if not Path(p).is_absolute() else Path(p).resolve() for p in args.paths]
        cwd_wanted = [(Path.cwd() / p).resolve() for p in args.paths]
        targets = wanted + cwd_wanted
        entries = [e for e in entries if any((ws.root / e.path).resolve().is_relative_to(t) for t in targets)]
    if not entries:
        print("No media found there. Put episodes under media/ (see media/README.md).")
        return 0
    ready: list[tuple[str, str, str | None, str | None]] = []
    failed = 0
    for i, e in enumerate(entries, 1):
        media = ws.root / e.path
        print(f"[{i}/{len(entries)}] {e.path}")
        chosen: list[int] = []

        def japanese_audio() -> int:  # probed only when audio is actually needed
            if not chosen:
                idx, audio_note = choose_japanese(audio_tracks(media))
                print(f"    audio: {audio_note}")
                chosen.append(idx)
            return chosen[0]

        retime = None
        try:
            sub = _pick_subtitle(ws, e.subtitles)
            if sub is not None:
                source, note = sub, f"Japanese subtitles ({sub.name})"
                if not args.no_sync and not args.dry_run:
                    retime = _sync_subtitle(ws, media, sub, japanese_audio)
            else:
                tdir = ws.transcripts / Path(e.path).parent.relative_to("media")
                existing = tdir / f"{media.stem}.{args.model}.json"
                if existing.is_file() and not args.retranscribe:
                    source, note = existing, f"existing machine transcript ({args.model})"
                elif args.dry_run:
                    try:
                        japanese_audio()
                    except ClipError as exc:
                        print(f"    audio: can't read it yet ({str(exc)[:120]})")
                    source, note = existing, f"would transcribe with {args.model}"
                else:
                    print(f"    transcribing with {args.model} on {args.device} (slow on CPU: roughly real time or longer)…")
                    _, source = transcribe_file(ws, media, audio_path=extract_audio(ws, media, japanese_audio()), model_size=args.model, device=args.device, compute_type=args.compute_type)
                    note = f"machine transcript ({args.model})"
            print(f"    text: {note}")
            if args.dry_run:
                continue
            english = None
            if not args.no_translations:
                sidecars = [ws.root / s for s in e.subtitles if (ws.root / s) != source]
                try:
                    english = find_english(media, sidecars)
                except ClipError as exc:
                    print(f"    translations: skipped ({exc})")
                if english is None:
                    print("    translations: none (no English text subtitles; image-based tracks can't be read)")
                elif english[1] == "file" and not args.no_sync:
                    en_sync = _sync_subtitle_segments(ws, media, english[0], japanese_audio, "English subtitles")
                    if en_sync:
                        english = (en_sync(english[0]), english[1], english[2])
            bundle, n, _tok = _tokenize_to_bundle(
                ws, source, sudachi=not args.no_sudachi, retime=retime, english=english, dictionary=not args.no_dictionary
            )
            print(f"    bundle: {ws.rel(bundle)} ({n} lines)")
            proxy = None
            if e.kind == "video" and not args.no_proxy:
                out, cached = make_proxy(ws, media, audio_index=japanese_audio())
                proxy = ws.rel(out)
                print(f"    video copy: {proxy}{' (already made)' if cached else ''}")
            pack = None
            if not args.no_audio_pack:
                out, cached = make_audio_pack(ws, media, japanese_audio())
                pack = ws.rel(out)
                print(f"    lesson audio: {pack} ({out.stat().st_size / 1e6:.1f} MB){' (already made)' if cached else ''}")
            ready.append((e.path, ws.rel(bundle), proxy, pack))
        except (ClipError, SudachiUnavailable, WhisperUnavailable, ValueError, OSError) as exc:
            failed += 1
            print(f"    failed: {exc}", file=sys.stderr)
    if ready:
        print("\nReady to import (SHIZEN → Media → Add media):")
        for path, bundle, proxy, pack in ready:
            print(f"  {path}\n    transcript: {bundle}" + (f"\n    video:      {proxy}" if proxy else "") + (f"\n    audio:      {pack}" if pack else ""))
    return 1 if failed else 0


def _cmd_clip(ws: Workspace, args: argparse.Namespace) -> int:
    media = ws.resolve_input(args.file)
    out, cached = make_clip(ws, media, parse_time(args.start), parse_time(args.end), audio_only=args.audio_only)
    print(f"{'Cached' if cached else 'Wrote'} {ws.rel(out)}")
    return 0


def _cmd_proxy(ws: Workspace, args: argparse.Namespace) -> int:
    media = ws.resolve_input(args.file)
    idx, note = choose_japanese(audio_tracks(media))
    print(f"Audio: {note}")
    out, cached = make_proxy(ws, media, height=args.height, audio_index=idx)
    print(f"{'Cached' if cached else 'Wrote'} {ws.rel(out)}")
    print("In SHIZEN, attach this .mp4 to the episode (Media → the episode → attach video).")
    return 0


def _cmd_serve(ws: Workspace, args: argparse.Namespace) -> int:
    from .server import serve

    process_args = [*(["--no-proxy"] if args.no_proxy else []), "--model", args.model]
    return serve(
        ws,
        host=args.host,
        port=args.port,
        extra_origins=tuple(args.allow_origin or ()),
        public_url=args.public_url,
        watch=not args.no_watch,
        watch_interval=args.watch_interval,
        process_args=process_args,
        rotate_token=args.new_token,
    )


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
    pr = sub.add_parser("process", help="transcribe (if no Japanese subtitles), tokenize and proxy every episode under PATH")
    pr.add_argument("paths", nargs="*", help="folders or files under media/ (default: all of media/)")
    pr.add_argument("--model", default="large-v3-turbo", choices=MODEL_SIZES)
    pr.add_argument("--device", default="cpu", choices=("cpu", "cuda", "auto"))
    pr.add_argument("--compute-type", default="int8")
    pr.add_argument("--retranscribe", action="store_true", help="ignore an existing machine transcript")
    pr.add_argument("--no-proxy", action="store_true", help="skip the browser-friendly video copy")
    pr.add_argument("--no-sudachi", action="store_true")
    pr.add_argument("--no-audio-pack", action="store_true", help="skip the small lesson-audio file")
    pr.add_argument("--no-dictionary", action="store_true", help="don't add JMdict meanings")
    pr.add_argument("--no-translations", action="store_true", help="don't attach English subtitle lines")
    pr.add_argument("--no-sync", action="store_true", help="keep a subtitle file's own timing")
    pr.add_argument("--dry-run", action="store_true", help="only say what would be done")
    pr.set_defaults(func=_cmd_process)

    sv = sub.add_parser("serve", help="serve your episodes to the SHIZEN app (this PC, and your phone via Tailscale)")
    sv.add_argument("--host", default="127.0.0.1", help="address to listen on (default 127.0.0.1: this PC only)")
    sv.add_argument("--port", type=int, default=8787)
    sv.add_argument("--public-url", help="the address your phone uses, e.g. https://my-pc.tailnet.ts.net (prints a pairing link)")
    sv.add_argument("--allow-origin", action="append", help="another app origin allowed to call the server")
    sv.add_argument("--no-watch", action="store_true", help="don't process new episodes automatically")
    sv.add_argument("--watch-interval", type=float, default=300.0, help="seconds between checks of media/ (default 300)")
    sv.add_argument("--no-proxy", action="store_true", help="when processing, skip the browser-friendly video copy")
    sv.add_argument("--model", default="large-v3-turbo", choices=MODEL_SIZES, help="speech model for episodes without subtitles")
    sv.add_argument("--new-token", action="store_true", help="make a new key (every device must pair again)")
    sv.set_defaults(func=_cmd_serve)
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
