# ADR 0002: Curriculum content is static JSON in git, not database rows
Status: accepted (2026-11-29)

**Decision:** Vocabulary, grammar, kanji, kana, sentences, milestones and
scenarios live in `content/*.json` with stable prefixed string ids. They are
bundled with the app. User tables refer to them by id, as text, with no
database foreign key.

**Why:** It works offline, costs nothing, can be reviewed and diffed in git, and
avoids keeping a database seed in step with the app. The brief's tables
`vocabulary`, `grammar` and `kanji` are therefore content files. User-specific
items, such as words picked up from media, can be added later as a
`user_items` table.

`exercise_attempts` from the brief is covered by `review_events`, which records
every graded attempt per (item, skill), together with `writing_entries`, which
stores free production.
