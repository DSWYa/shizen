# Spaced repetition (SRS)

Code: `engine/src/reviews/` (pure TypeScript, tested) and
`frontend/src/features/review/` (the Review page).

## Data

- `review_events` is an **append-only** log and the source of truth. One row
  per graded exercise: `(item_id, skill, grade, reviewed_at, exercise_type,
  sentence_id, errors, duration_ms)`.
- `review_schedule` is a **cache**: one row per `(item_id, skill)` holding the
  FSRS memory state and `successful_recalls`. It can always be rebuilt from
  events.
- Skills are scheduled independently. A reading success never moves the
  written-production schedule.

Each grade writes both rows in one Dexie transaction through `putRow`
(`features/review/review-repo.ts`), so the cache and the log never disagree on
a single device.

## Algorithm: FSRS-7 via ts-fsrs 6 (`fsrs.ts`)

- Model: FSRS-7 (ts-fsrs 6 default), default weights, **no fuzz**. Fuzz is off
  so that replay is deterministic.
- The scheduler is built synchronously with `defineScheduler({ model:
  FSRS7Model, chrono: dateChrono })` and the same middleware stack as ts-fsrs's
  async `DefaultScheduler` preset (desired retention, stats, scheduled days,
  learning steps `1m, 10m`, relearning step `10m`, maximum interval, monotonic
  interval). A test checks it gives the same results as `DefaultScheduler`.
- Desired retention comes from `user_preferences.desired_retention`
  (default 0.9, clamped to 0.7–0.97).
- `applyReview(memory | null, grade, at, params)` is pure. A timestamp earlier
  than the last review (clock skew between devices) is treated as the last
  review time.
- `previewIntervals` labels the grade buttons ("10m", "4d", "3mo").
- `retrievability` returns the model's recall probability now (0 for new).

### MemoryState mapping

| MemoryState | ts-fsrs card |
|---|---|
| `due` (ISO) | `dueAt` (Date) |
| `last_review` | `lastReviewAt` |
| `scheduled_days` | `scheduledDays` |
| `state` `new/learning/review/relearning` | `state` 0–3 (+ `scheduleStatus`) |
| `stability`, `difficulty`, `reps`, `lapses` | same |
| `elapsed_days` | computed by us (days since previous review); removed in v6 |
| `stability_fast`\* | `stabilityFast` (FSRS-7 fast trace) |
| `learning_step`\* | `learningStep` |

\* Not in the shared contract yet. They are stored inside the `memory` JSON
when available. If a row lacks them, we fall back to `stability` and step 0.
That fallback is approximate, and replaying the events restores the exact
values. The contract change has been requested.

## Successful recalls

`successful_recalls` counts events graded **good or easy** for that
(item, skill) **without a hint**. It drives the script stage for reading. The
contract has no `hinted` column, so the UI caps a hinted answer at **hard**
(`capGradeForHint`). As a result, good/easy always means an independent
recall. Replay also respects an optional `hinted` field if one is ever added.

## Replay (`replay.ts`)

`rebuildSchedule(events, params)`:

1. Drops tombstoned events (`deleted_at` set) and de-duplicates by `id`.
2. Sorts by `reviewed_at`, then by `id` to break ties.
3. Folds each (item, skill) group through `applyReview` from `null`.

The result is deterministic and does not depend on input order, so merging two
devices' logs in any order gives the same schedule. `reconcileSchedule(existing,
rebuilt, newId)` returns the minimal set of rows to write. It keeps existing row
ids and `suspended` flags, creates rows that are missing, and leaves alone rows
that have no events (introduced but never reviewed).

Sync conflict recovery for `review_schedule` works like this: merge
`review_events`, then call `rebuildSchedule`, then `reconcileSchedule`, then
`putRow` each write.

## Queue policy (`queue.ts`)

`buildQueue(rows, now, opts)` returns `{ tasks, dueTotal, dueIncluded,
remainingDue, newIncluded, newAvailable, sessionsToClear, estimatedMinutes,
nextDueAt }`.

- **Fixed session budget by mode:** `low_energy` 3, `normal` 10, `deep_dive`
  30. The budget never grows with the backlog.
- **Ranking:** due pairs are ranked by `1 − retrievability`, so the pairs most
  likely to be forgotten come first, not the ones with the most days overdue. A
  stable item that is 60 days late but still well remembered can wait. A
  fragile item that is one day late cannot. Boosts: +0.2 for weak pairs (from
  `weakness.ts`), +0.15 for pairs in (re)learning.
- **No punishing backlog:** anything outside the budget stays due and is picked
  up by later sessions, still in retrievability order. This spreads the
  overflow across sessions without rewriting due dates, and the event log stays
  honest. The UI says "N more are waiting. No need to catch up all at once."
  It never asks for the whole backlog.
- **New items** only fill space left by reviews, and are not added while
  reviews are waiting. Caps: 0 / 3 / 8 per session by mode. Candidates are
  `review_schedule` rows in state `new` with 0 reps, plus `opts.newCandidates`
  (from the learning engine), highest priority first. Suspended pairs are never
  offered.
- **Variety:** at most 2 tasks per item per session (`maxPerItem`), and
  `interleave` never puts the same item twice in a row and avoids repeating a
  skill back to back.
- **Estimates:** seconds per task by skill (recognition 20–25 s, production
  35–45 s, +30 s for a new item). `dailyLoadEstimate` returns the honest load
  for the next 24 h (`reviewsDue`, `minutes`) and separately
  `sessionMinutes`, which is what one session actually asks for.

## Weakness (`weakness.ts`)

Over a recent window (default 30 days):

- **Weak pair:** at least 3 recent reviews with an again-rate of at least 34%,
  *or* at least 3 lifetime lapses. A lapse is an "again" after the pair had
  been answered successfully, so first-contact misses are not lapses. Pairs
  with no recent activity are never flagged.
- **Error pattern:** an error category seen at least 3 times across at least 2
  different items (one item repeating an error is a weak pair, not a pattern).
- `buildRecommendations` returns at most 5 `{ skill, itemIds, reason, kind }`
  for the Progress page, worded calmly ("Particles came up in 4 recent
  answers. A short focused set could help it settle."). `weakKeys` feeds the
  queue boost.

## Review UI

- Opens on an overview with the session size (mode toggle, default from
  preferences), counts and estimated minutes, and the calm remaining note.
  When nothing is due, it says so, shows when the next review is, and links to
  `/learn`.
- Each task is built by the injected `ExerciseProvider` (see the integration
  point in `exercise-provider.tsx`). If no exercise exists for a task, the
  task is skipped and the summary says so.
- Grading flows: `auto` means check, then Continue with the suggested grade.
  `auto_then_self` means check, then the learner confirms or overrides the
  grade. `self` means an optional attempt, reveal, then grade.
- The input uses `lang="ja"`. Enter during IME composition never submits.
  Keys 1–4 grade, and Space/Enter reveals (ignored while typing). Buttons are
  large on mobile.
- Sentences show a provenance label and register tags.
