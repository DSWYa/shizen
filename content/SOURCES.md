# Content sources and licences

Every item in `content/*.json` can carry a `source` key (vocabulary) or a
`provenance` (sentences). This file says what those mean and what licences
apply. Update it whenever you import data from anywhere new.

## Source keys

| Key | What it covers | Licence / status |
|---|---|---|
| `shizen-editorial` | Vocabulary entries, grammar points, kanji entries, milestones, can-dos, scenarios and all example sentences in this first release. | SHIZEN's own work. Written during development by an AI model (Claude) for SHIZEN, guided by `docs/research/curriculum.md`. **Not yet reviewed by a native speaker**; see "Review status" below. |

## What each file is based on

- **kana.json**: the standard modern hiragana and katakana tables (basic,
  dakuten, handakuten and yōon), with Hepburn romaji. ぢ and づ use `di` and `du`
  so prompts are unambiguous (Hepburn would give `ji` and `zu`); を is `wo`.
  Confusable pairs (ぬ/め, ね/れ/わ, シ/ツ, ソ/ン, …) are SHIZEN's own list.
  Facts about the writing system are not copyrightable.
- **kanji.json**: only kanji that appear in `vocabulary.json`. Meanings,
  on/kun readings and stroke counts were written from general knowledge, **not
  copied from KANJIDIC2**. Stroke counts are omitted where the count differs by
  glyph standard (餃, 箸). If KANJIDIC2 data is imported later, it is CC BY-SA
  4.0 (EDRDG): keep it in a separate file, credit EDRDG on an About/Sources
  screen, and keep share-alike terms for that file.
- **vocabulary.json**: the word list follows the milestone 1–2 starter list in
  `docs/research/curriculum.md` section (f), plus items from its backlog
  (おいしい, 袋, レシート, ポイントカード, お箸, 辛い, 別々, 大盛り) and a few
  scenario needs (ラーメン, 餃子, 食券, とりあえず, おすすめ helpers).
  - Milestone 3 (`m:shop`) follows the research doc's milestone 3
    specification: can-dos, grammar order, scenario phrases and register
    notes. It reuses twelve milestone 1–2 items (いくら, これ／それ／あれ,
    サイズ, 袋, レシート, ポイントカード, 現金, カード, 円, 大丈夫) and adds
    the Sino-Japanese numbers 一〜十, 百, 千 and 万 for prices. Priorities are
    editorial judgments, as above.
  - Milestone 4 (Navigate Japan) follows the milestone 4 section of the
    research doc: can-dos, grammar order, scenario phrases and register
    notes. It adds a few direction and station words the scenarios need
    (角, 信号, 近く, 前, 乗り場, ホーム, 終点, 入口, 忘れ物). The IC card entry
    is ICカード, with the brand names people actually say (Suica, PASMO,
    ICOCA) as alternates. Announcement phrases (まもなく, 参ります,
    ドアが閉まります, ご注意ください) are `passive` and labelled `service`.
    Station names in sentences (新宿, 渋谷, 上野…) are real places but carry
    no vocabulary entry.
  - Milestone 5 (Casual conversation) follows the milestone 5 section of
    the research doc: can-dos, grammar order, scenario phrases and register
    notes. Word choice was also steered by the most frequent words SHIZEN
    did not yet teach in the learner's own anime episodes (する, いる, ある,
    なる, やる, 来る, 言う, 思う, わかる, ねえ, お前, 君, みんな, やっぱり…).
    Those counts only informed the selection; no counts or media text are
    shipped. Plain-form verbs (する, 食べる, わかる…) are new items even where
    a polite set phrase exists (わかりません, ありがとうございます), because
    the plain form is what learners must produce and recognise in casual
    speech. Character speech (〜だぜ, stylized 〜わ, 俺様, ござる) and the
    pronouns 君, お前, あいつ are `recognition` items labelled `anime`,
    `stylized` or `rough`, with "never say" guidance. Sentences
    `s:casual-*` are generated, mostly `casual`, with polite contrast
    versions.
  - Milestone 6 (Make friends and arrange plans) follows the milestone 6
    section of the research doc: can-dos, grammar order, scenario phrases
    and register notes. It adds days of the week, dates (〜月, 〜日), times
    (〜時, 〜時半, 午前／午後), invitation and refusal words (今度, 遊ぶ,
    暇, 空く, 用事, 難しい, 残念…) and messaging words (LINE, 連絡, 了解, 送る).
    LINE is written in Latin letters, as people write it, with the reading
    ライン. It reuses 一緒, ちょっと, いい, 大丈夫, 分 and 時間. Words from
    milestone 5 (楽しい, ありがとう, する, 来る…) were linked after the merge.
  - `priority.spokenFrequency` and `priority.usefulness` are **editorial
    judgments**, mapped from the research doc's qualitative bands
    ("core-spoken", "high", "medium", "service-script"). They are not corpus
    counts. No CEJC or BCCWJ figures are shipped, because their redistribution
    licences are unconfirmed or restrictive (see the research doc, section a).
  - `priority.personalInterest` is a baseline for the learner profile in the
    brief (anime, manga, games, tech, music). The engine raises it further
    from the learner's own interests.
  - Glosses are SHIZEN's own English, not JMdict text.
- **grammar.json**: explanations and spoken variants in SHIZEN's own words.
  The learning order follows the research doc's milestone specifications.
- **milestones.json**: titles and can-do statements are SHIZEN's own wording
  (the research doc deliberately avoids copying JF Can-do or IRODORI text).
  Milestones 1–6 can-dos have evidence. Can-dos for milestones 7–10 have no
  evidence yet and are not measurable.
- **sentences.json**: every sentence has `provenance: "generated"`. They are
  example sentences written by an AI model for SHIZEN. None are quotes from
  media, and none come from Tatoeba or any other corpus. The app must label
  them as generated practice sentences.
  Milestone 4 sentences (`s:nav-*`) include announcement-style lines;
  these are generated imitations of typical wording, not transcripts of
  real station announcements.
  Milestone 6 sentences (`s:plans-*`) are mostly casual speech between
  friends, plus some polite lines for new acquaintances. Lines marked
  "(LINE message)" in English imitate text-message style; they are
  generated, not real chat logs.
- **scenarios.json**: dialogues written for SHIZEN. Partner lines are typical
  service and first-meeting phrasing, not transcripts of real recordings.
  The milestone 6 scenarios (`sc:invite-new-friend`, `sc:running-late-line`)
  are invented conversations between friends, the second in LINE style.

## Review status

The Japanese has been written carefully for natural, current, register-correct
usage, but it has **not been checked by a native speaker yet**. Before treating
the content as final:

1. Have a native speaker review `sentences.json`, `scenarios.json` and the
   `notes` / `variants` fields.
2. When a sentence is corrected by a human, keep `provenance: "generated"`
   unless the human rewrote it from scratch (then use `"human"`).

## Adding data from outside sources

| Source | Licence | Rules |
|---|---|---|
| Tatoeba sentences | CC BY 2.0 FR (a CC0 subset exists) | Use `provenance: "human"`, record the Tatoeba sentence id and author in a `source` note here, prefer native-owned sentences, credit Tatoeba. Audio has per-file licences: do not reuse audio with an empty licence field. |
| JMdict / KANJIDIC2 (EDRDG) | CC BY-SA 4.0 | Keep in separate files; credit EDRDG on an About/Sources screen; share-alike for those files; keep copies updated. |
| CEJC / BCCWJ frequency lists | Unconfirmed / CC BY-NC-ND | Internal reference only. Do not ship ranks or counts. |
| IRODORI / JF Can-do | JF terms (non-commercial, credit) | Do not copy text. You may cite, e.g. "aligned with IRODORI Starter L1". |
| Media transcripts | Copyright of the rights holder | Only as `provenance: "authentic"` with a `sourceRef`, from the learner's own imported media, never bundled in `content/`. |
