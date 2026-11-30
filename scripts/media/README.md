# shizen-media: local media pipeline

Optional tools that run on your own PC. They read files you put under `media/`
and write everything to `generated/`. Both folders are gitignored. Nothing is
uploaded, and nothing is downloaded from streaming services. Only use media you
own or are allowed to access. Do not break DRM.

| Command | What it does | Needs |
|---|---|---|
| `scan` | Lists media files in `media/` and the subtitle, transcript and bundle files that match them | nothing |
| `process [paths…]` | For every episode under the paths (default all of `media/`): tokenizes its Japanese subtitle file, or transcribes it with large-v3-turbo when there is none (reusing an earlier transcript), adds JMdict meanings to content words (when `generated/dictionaries/jmdict/jmdict-eng-*.json` is present; indexed to SQLite once), attaches English lines from the release's own English text subtitles, then makes the proxy. A downloaded subtitle is **auto-synced** to this release first (offset, 25/23.976 fps speed, and per-section nudges, matched against voice activity in the Japanese audio; `--no-sync` keeps its timing). Skips finished work; `--dry-run` only reports | the `tokenize` and `transcribe` extras, FFmpeg |
| `transcribe <file>` | Runs faster-whisper and writes `generated/transcripts/<name>.<model>.srt` and `.json` | `transcribe` extra and a model download |
| `tokenize <subtitle\|transcript.json>` | Runs SudachiPy and writes `generated/bundles/<name>.shizen.json` for the web app to import | `tokenize` extra (or `--no-sudachi`) |
| `clip <file> --start S --end S` | Cuts a short clip with FFmpeg into `generated/clips/`. Clips are cached by a hash and only made when you ask | FFmpeg on PATH |
| `proxy <file> [--height 480]` | Writes a small H.264/AAC MP4 of a whole episode to `generated/proxies/`, with the same timeline, so browsers can play it (HEVC/FLAC can't). Cached | FFmpeg on PATH |

## Setup

Requires [uv](https://docs.astral.sh/uv/). Run these from the repo root:

```sh
uv sync --project scripts/media                         # core only: scan, clip, tokenize --no-sudachi
uv sync --project scripts/media --extra tokenize        # + SudachiPy and sudachidict-core (~70 MB)
uv sync --project scripts/media --extra transcribe      # + faster-whisper (CTranslate2)
uv sync --project scripts/media --all-extras            # everything
```

If a dependency has no wheel for your Python version yet, pin an older one with
`uv python pin 3.12` inside `scripts/media/`.

## Usage

```sh
uv run --project scripts/media shizen-media scan
uv run --project scripts/media shizen-media process media/anime/show --dry-run
uv run --project scripts/media shizen-media process media/anime/show
uv run --project scripts/media shizen-media tokenize media/anime/show/ep01.ja.srt
uv run --project scripts/media shizen-media transcribe media/podcast/ep5.mp3 --model small
uv run --project scripts/media shizen-media tokenize generated/transcripts/podcast/ep5.small.json
uv run --project scripts/media shizen-media clip media/anime/show/ep01.mkv --start 83.2 --end 89.0
uv run --project scripts/media shizen-media proxy media/anime/show/ep01.mkv
uv run --project scripts/media shizen-media transcribe media/anime/show/ep01.mkv --model large-v3-turbo
```

Paths can be relative to the current folder or to the repo root. The tool
refuses to read input from outside `media/` (or `generated/` for `tokenize`)
and refuses to write anywhere except `generated/`. Outputs mirror the folder
under `media/` (`media/anime/show/ep01.mkv` → `generated/bundles/anime/show/…`), so
episodes with the same file name in different shows never overwrite each other. Use `--root` to point at a
different checkout.

The easy way is the media server: `uv run --project scripts/media shizen-media serve`
(or the **SHIZEN media server** desktop shortcut). It processes new episodes on its own and
serves them to the app, which imports them automatically and streams video and audio.
See [docs/MEDIA_SERVER.md](../../docs/MEDIA_SERVER.md).

To import a bundle by hand instead, open SHIZEN, go to **Media → Add media** and choose the
`.shizen.json` file. The bundle stores only the source file's *name*, never
its path.

## Transcription: limits and costs

- The default is `--model small --device cpu --compute-type int8`, which runs on
  any PC. It is slow: roughly real time to a few times faster on a modern CPU.
  With an NVIDIA GPU and CUDA you can use `--device cuda --compute-type float16`.
  A GPU is optional.
- **The first run downloads the model** from Hugging Face into your cache:
  tiny about 75 MB, small about 460 MB, large-v3 about 3 GB.
- Whisper output is a **machine transcript**. It can mishear words, drop lines,
  and sometimes invent ("hallucinate") text that was never said, especially
  over music or silence. Bundles made from it are marked
  `machine_transcript: true`, and the app labels them. Never present a
  machine transcript as authentic dialogue without checking it.

## Tokenization

SudachiPy split mode C (the longest units) with `sudachidict-core`. Each token
records `surface`, `reading` (hiragana), `lemma` (the dictionary form),
`lemma_reading` and coarse `pos`. The web app links tokens to the SHIZEN
vocabulary by lemma, so inflected forms such as 食べ+まし+た link correctly.
This is more accurate than the in-browser lexicon matcher.

## Tests

```sh
cd scripts/media && uv run pytest
```

The tests use small text fixtures and a fake Whisper model. No model is
downloaded. The FFmpeg test makes a 4-second test video with `lavfi`. The
SudachiPy test is skipped unless the `tokenize` extra is installed.


## Dictionary (JMdict)

Word meanings come from JMdict, © the Electronic Dictionary Research and
Development Group (EDRDG), licensed CC BY-SA 4.0
(https://www.edrdg.org/edrdg/licence.html). Use the JSON edition from
https://github.com/scriptin/jmdict-simplified/releases (`jmdict-eng-*.json.zip`),
unzipped into `generated/dictionaries/jmdict/`. It is gitignored and never
committed; the meanings travel only inside the learner's own bundles, and the
app credits EDRDG wherever they show.
