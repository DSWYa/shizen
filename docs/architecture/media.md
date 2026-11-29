# Media & immersion architecture

Owner: Workstream C. Code: `engine/src/media/`, `frontend/src/features/media/`, `scripts/media/`.

## Pipeline

```
 subtitle / transcript file (.srt .vtt .ass .ssa .txt)        local PC only (optional)
        │  read in the browser (File API)                     media/<file>  ──► shizen-media transcribe (faster-whisper)
        ▼                                                                     │      → generated/transcripts/*.srt|json
 engine/media parseSubtitles()  ── or ──  parseBundle()  ◄── .shizen.json ◄── shizen-media tokenize (SudachiPy)
        │  ParsedSegment[] (cleaned text, speaker, nonDialogue)                 → generated/bundles/*.shizen.json
        ▼
 buildLinker(lexicon).link(text)   |  importBundleSegments() (lemma links)
        │  SentenceToken[] (surface, reading, vocabId?)
        ▼
 computeMediaStats(segments, knownSet) → MediaStats (ESTIMATE)
        │
        ▼
 putRow('media') + putRow('media_segments')  → IndexedDB → outbox → Supabase (user data, RLS)
        │
        ▼
 Media pages: library · add · detail (Exploration / Learning / Challenge / Listening) · selectClips()
```

The video or audio file never enters this pipeline. The browser plays it from
an object URL. `MediaRow.local_key` is an opaque `local:<uuid>`. In Chromium,
the `FileSystemFileHandle` is stored in a separate IndexedDB database
(`shizen-media-local`) on this device only. That database is never synced.
Other browsers ask the user to select the file again after a reload, and so
does any other device.

## Engine modules (`engine/src/media`, pure TS, Vitest)

| File | Purpose |
|---|---|
| `parse-srt.ts`, `parse-vtt.ts`, `parse-ass.ts`, `parse-text.ts`, `parse.ts` | Format parsers and `parseSubtitles(text, filename)`, which detects the format from the extension, then from the content |
| `normalize.ts` | BOM/CRLF handling, tags and `{\…}` overrides, ruby (`<rt>`, `《》`, `漢字(かな)`), speaker labels (`（太郎）`, `太郎：`, `<v>`, the ASS Name field), sound-effect detection (`［拍手］`, `（笑）`, `♪`) |
| `inflect.ts`, `link.ts` | Greedy longest-match linking against a lexicon, using written forms, readings and alternates, with katakana and hiragana treated as equal. Covers approximate conjugations of ichidan, godan, suru and kuru verbs and i-adjectives |
| `coverage.ts` | `estimatedCoverage`, `uniqueVocab`, `newVocabCandidates`, `speechRate`, `difficulty`, `computeMediaStats` |
| `clips.ts` | `selectClips`: 3–10 s dialogue windows with mostly known words and 1–3 unknown ones. Merges adjacent short cues and never returns overlapping windows |
| `bundle.ts` | Validates `.shizen.json` and links its tokens by lemma |

The display text keeps sound-effect brackets so the transcript stays a faithful
copy of the file. `dialogueText()` and `isDialogueSegment()` strip them for
coverage and clip selection. Overlapping cues are kept as separate segments,
ordered by start time.

### Linking is approximate
- It uses longest match only, with no grammar model. Kana-only text can match
  the wrong word. Ambiguous kana homophones (for example かみ, which could be
  紙, 髪 or 神) are segmented but left unlinked, unless exactly one candidate
  is normally written in kana.
- Inflection comes from a finite table of common forms (for example
  食べました, 読んでる, 暑かった, 勉強します, 来なかった). Rare forms, and
  chains of auxiliaries beyond that table, stay unlinked.
- Unmatched text is grouped by script (kanji, hiragana or katakana runs).
  Joining the tokens' surfaces always reproduces the original text.
- The lexicon is a parameter (`{id, written, reading, alternates?, pos?, meanings?}[]`).
  The frontend reads `content/vocabulary.json` lazily through
  `import.meta.glob`. If that file is missing, the UI says coverage can't be
  estimated.

### Coverage is an estimate
`estimatedCoverage` is the number of known word tokens divided by the number
of counted word tokens, with SFX/music lines excluded. Unlinked particles and
copulas (`FUNCTION_WORDS`) are left out of the denominator. Unlinked words
count as unknown. `difficulty` is `0.6·(1−coverage) + 0.2·unlinked share +
0.2·speed`, where speed is in characters per second, 4 maps to 0 and 12 maps
to 1. Both numbers are heuristics, not validated measures. The UI always
labels coverage as **"estimated vocabulary coverage — not measured
comprehension"**.

## Formats

**Import bundle** (`*.shizen.json`, version 1):

```json
{ "kind": "shizen-media-bundle", "version": 1, "generator": "shizen-media 0.1.0",
  "tokenizer": "sudachipy 0.7.0 / sudachidict-core / mode C",
  "source": { "file": "ep01.ja.srt", "format": "srt|vtt|ass|txt|whisper" },
  "machine_transcript": false,
  "segments": [{ "idx": 0, "start_ms": 1000, "end_ms": 3500, "text": "…", "speaker": null,
                 "tokens": [{ "surface": "食べ", "reading": "たべ", "lemma": "食べる", "lemma_reading": "たべる", "pos": "動詞" }] }] }
```

`source.file` is a file name only and never a path. If a segment's token
surfaces don't join back to its text, the segment is re-linked in the browser.
Auxiliaries (助動詞) and て/で particles that follow a verb or adjective are
folded into that word on import, so 食べ+まし+た becomes one token,
食べました, linked to 食べる.

**Whisper transcript JSON** (`generated/transcripts/<stem>.<model>.json`,
kind `shizen-whisper-transcript`) contains segments with `avg_logprob` and
`no_speech_prob`. Running `tokenize` on it produces a bundle with
`format: "whisper"` and `machine_transcript: true`.

## Legal and honesty boundaries
- SHIZEN never streams, scrapes or downloads media, and never circumvents DRM.
  The user brings files they own or can legally access.
- Video and audio files stay on the device. Only the transcript text and the
  metadata sync, to the user's own RLS-protected rows. Transcripts of
  commercial subtitles are personal study data and are never published or
  bundled with the app.
- Dialogue is never invented. Lines shown are the user's subtitle file, or a
  machine transcript labelled as such (Whisper can mishear words or invent
  lines). Sentences taken from media must use `provenance: 'authentic'` with
  `sourceRef.mediaId`. Machine transcripts should not be marked authentic
  without review.
- Coverage and difficulty are estimates and are labelled as estimates.
- Clips are cut only on demand (`shizen-media clip`) and cached by hash in
  `generated/clips/`. Nothing is pre-rendered. In the browser, "clips" are
  played by seeking the attached file.

## Tokenizer decision (input to ADR 0003)
The prototype confirms that the ADR's layered plan works, with one change in
priority:
1. **Browser default: lexicon longest-match plus an inflection table**
   (implemented). It needs no download, links straight to SHIZEN vocabulary
   ids, and is good enough to estimate coverage.
2. **Local, accurate path: SudachiPy bundles** (implemented). SudachiPy 0.7.0
   with sudachidict-core installs through uv on Windows (Python 3.11). Linking
   by lemma fixes most inflection misses.
3. **lindera-wasm: deferred, not rejected.** It would add a lazy-loaded
   dictionary of about 10.5 MB, plus OPFS caching and CORS checks, for a
   modest accuracy gain over (1) when no bundle exists. Reconsider it once real
   lexicon coverage numbers show the gap matters.

## Not built yet
Per-kanji furigana (readings currently follow known *vocabulary*), grammar
detection per line, adding or replacing a transcript on an existing item,
series grouping (`series_id`), manga OCR, in-browser clip export, and a "mark
as known" action from the word sheet.
