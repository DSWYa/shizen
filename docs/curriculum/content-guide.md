# Content guide

How to add or change SHIZEN curriculum content in `content/`. The data shapes
are defined in `engine/src/types.ts`. `validateContent()` in
`engine/src/content.ts` enforces the rules below, and runs in the engine tests.

## Files

| File | Type | Notes |
|---|---|---|
| `kana.json` | `KanaInfo[]` | Hiragana and katakana: basic, dakuten, handakuten and yōon. |
| `kanji.json` | `KanjiInfo[]` | Only kanji that appear in vocabulary. |
| `vocabulary.json` | `VocabularyItem[]` | Words and set phrases. |
| `grammar.json` | `GrammarPoint[]` | Patterns, in learning order. |
| `sentences.json` | `Sentence[]` | Tokenised example sentences. |
| `milestones.json` | `Milestone[]` | All ten milestones with can-dos. |
| `scenarios.json` | `Scenario[]` | Conversation practice. |
| `SOURCES.md` | | Sources, licences and review status. |

All files are UTF-8 JSON arrays, indented with two spaces.

## Checking your change

```sh
pnpm --filter @shizen/engine test     # includes content validation
pnpm typecheck
```

The content tests fail on any validation **error**. They also fail on
warnings for milestones 1–2, and when an active item or a grammar point in
milestones 1–2 has fewer than two example sentences.

## Ids

- Prefixes: `v:` vocabulary, `g:` grammar, `k:` kanji, `kana:` kana,
  `s:` sentence, `sc:` scenario, `m:` milestone. Can-dos are
  `<milestone id>/cdN`.
- Vocabulary: `v:` + a romaji slug of the word, lower case, hyphens between
  words: `v:okaikei-onegaishimasu`, `v:raamen`. Long vowels are written out
  (`koohii`, `geemu`).
- Grammar: `g:` + a short romaji description of the pattern: `g:wo-kudasai`.
- Kanji and kana: the character itself: `k:食`, `kana:ぬ`.
- Sentences: `s:<area>-NNN`, e.g. `s:food-033`. Areas so far: `greet`,
  `intro`, `comm`, `food`, `pay`, `konbini`.
- **Never rename, renumber or reuse an id once it has shipped.** User review
  data refers to these ids. To retire an item, remove it from milestones and
  leave a note in the PR; do not give its id to something else.

## Vocabulary

- `written`: how natives normally write it. Use kana when that is the norm
  (わかりません, おすすめ). Put other spellings in `alternates` (分かりません,
  オススメ); answer checking accepts them.
- `reading`: kana only. Hiragana for native words, katakana stays katakana.
- `kanji`: one `k:` id for each distinct kanji character in `written`, and
  nothing else. 々 is an iteration mark, not a kanji. Add any new kanji to
  `kanji.json`.
- `intent`: `active` (learner should say it), `passive` (understand when
  heard, e.g. staff phrases), `recognition` (know it exists, e.g. 俺).
- `registers`: at least one. Staff-only phrases are `service` plus
  `honorific` or `humble`.
- `priority`: three numbers from 0 to 1. These are editorial judgments, not
  corpus counts. Record where they came from in `SOURCES.md`.
- `hearWhen` / `sayWhen`: short and concrete. Say so when the learner should
  never say it ("Never: it is staff-only").
- `milestones` must match the milestone's `vocabIds`, in both directions.

## Grammar

- `pattern` uses placeholders like `N`, `V`, `PLACE`, `NUMBER`.
- `explanation` is short Markdown in English.
- `variants` hold the natural spoken forms, what they come from, and their
  register (なにをしているの → なにしてるの).
- `prerequisites` are grammar ids. No cycles.
- The order in `grammar.json` is the learning order inside a milestone. The
  engine introduces at most one grammar point per lesson, taking the first one
  whose prerequisites the learner has met.

## Sentences

- **Provenance is mandatory and must be honest.**
  - `generated`: written by an AI or a template. This includes everything
    Claude writes. Never present these as quotes.
  - `human`: written by a person, or taken from a human-authored open source
    such as Tatoeba (record the source and licence in `SOURCES.md`).
  - `authentic`: verbatim from real media. Requires `sourceRef`. Media
    sentences come from the learner's own imports, not from `content/`.
- Natural, current Japanese only. No textbook-isms (私の名前は〜です), no
  sentences nobody would say. Keep most of the words inside the milestone's
  vocabulary.
- `registers`: label every sentence (`polite`, `casual`, `rough`,
  `service`, …).
- `tokens` must join exactly to `ja`, punctuation included.
  - Every token with kanji needs a kana `reading`.
  - Link words with `vocabId`. Link the pieces of a pattern with `grammarIds`.
    Tag the particle of a pattern (が in が好きです): grammar cloze exercises
    gap the tagged particle. Tag the set phrase or the number for patterns
    without a particle.
  - A token's `vocabId` may point at a related surface form: `お名前` →
    `v:namae`, `おいしかった` → `v:oishii`. That is fine, but give the token its
    own reading.
- `vocabIds` / `grammarIds` must include everything the tokens link. A
  sentence can list extra grammar that has no single token (for example
  `g:service-keigo`).
- Write several sentences per item, in different contexts. Reviews rotate
  through them and never use one sentence as the only test of an item.

## Milestones and can-dos

- All ten milestones exist with stable ids and `order` 1–10.
- A can-do is measurable only if it has `evidence`: `{ itemId, skill,
  minStability? }`. Evidence is met when the learner's review row for that
  (item, skill) has been reviewed, is not suspended, and has FSRS stability of
  at least `minStability` days (default 3, in
  `engine/src/learning/progression.ts`).
- Pick skills that prove the statement: listening for "understand",
  written or spoken production for "say", grammar application for patterns.
- Write can-dos in SHIZEN's own words. Do not copy JF Can-do or IRODORI text.

## Scenarios

- Partner turns: `ja` plus an English `en`.
- Learner turns: `en` is the goal; `accepted` lists every natural answer you
  can think of, each with `registers` and a short `note` explaining how it
  differs from the others.
- Slots: `{name}`, `{country}`, `{job}`, `{hobby}` in an accepted answer match
  any text the learner types there (`はじめまして。{name}です。`).

## Kana

- `romaji` is lower-case Hepburn, except ぢ `di`, づ `du` (unambiguous prompts)
  and を `wo`. Answer checking accepts other romanisations (si, tu, hu…).
- `confusables` must exist in the kana set. Keep pairs symmetric.

## How the engine uses the content

- `@shizen/engine/content` exports the bundled data (`content`,
  `contentBundle`) and `validateContent()`.
- The main `@shizen/engine` barrel exports the pure helpers
  (`buildContentIndex`, lookups, `validateContent(bundle)`), the learning
  modules and the exercise builder and checker. It does not import the JSON.
- Script stage of a word depends on successful reading recalls: 0–2 kana,
  3–4 kana with kanji, 5–7 furigana, 8+ kanji (tunable).
