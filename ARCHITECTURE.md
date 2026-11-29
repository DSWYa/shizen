# SHIZEN Architecture

SHIZEN (自然) is a local-first, installable web app (PWA) for learning Japanese.
It runs fully in the browser. Supabase handles sign-in and syncs data between
devices. Claude is never needed at runtime.

```
 ┌──────────────── Browser (desktop / phone, PWA) ─────────────────┐
 │  frontend/  React 19 + Vite + Tailwind v4 + React Router          │
 │     │  calls                                                       │
 │     ▼                                                              │
 │  engine/  pure TypeScript, no DOM, no network                      │
 │     learning/  progression, priority, script stages, mastery       │
 │     reviews/   FSRS (ts-fsrs), scheduling, weakness, session build │
 │     exercises/ contextual exercise + answer checking               │
 │     media/     subtitle parsing, segmenting, coverage              │
 │     │                                                              │
 │  frontend/src/services/db    Dexie (IndexedDB), the store on device│
 │  frontend/src/services/sync  outbox push / cursor pull  ───────────┼──► Supabase
 └────────────────────────────────────────────────────────────────────┘     Auth + Postgres + RLS
        ▲ static files (HTML/JS/JSON content)                                 (user data only)
   GitHub Pages ◄── GitHub Actions (build + deploy on push to main)

 Local PC only (optional): scripts/media/  Python + FFmpeg + faster-whisper + SudachiPy
   → reads media/ (gitignored), writes generated/ (gitignored) and import bundles
     (JSON) that the web app imports. Media files are never uploaded.
```

## Layers and ownership

| Path | Contents | Rules |
|---|---|---|
| `engine/src/types.ts` | **Shared data contracts** | Lead-owned. Changes need coordination. |
| `engine/src/learning/` | progression, priority heuristic, script stage, milestone evidence | Pure functions + tests |
| `engine/src/reviews/` | FSRS wrapper, event replay, queue building, weakness detection | Pure functions + tests |
| `engine/src/exercises/` | exercise generation from content, answer checking/error categories | Pure functions + tests |
| `engine/src/media/` | SRT/VTT/ASS/TXT parsing, segment selection, vocab coverage | Pure functions + tests |
| `content/` | Curriculum JSON: vocabulary, grammar, kanji, kana, sentences, milestones, scenarios | Validated by `engine` tests; stable ids |
| `frontend/src/app/` | shell, router, layout, nav | Agent A |
| `frontend/src/components/` | design-system components | Agent A |
| `frontend/src/features/<name>/` | one folder per feature, each exports a page | the feature's owner |
| `frontend/src/services/db/` | Dexie schema mirroring `SYNC_TABLES` | Agent E |
| `frontend/src/services/sync/`, `supabase.ts`, `auth` | sync engine, client, auth | Agent E |
| `backend/supabase/migrations/` | SQL migrations, RLS, tests | Agent E |
| `scripts/media/` | local Python media pipeline | Agent C |

The engine never imports from the frontend. The frontend calls the engine and
reads and writes data only through `services/db` hooks and repositories.

## Data model

**Curriculum content** (shared, read-only) is static JSON under `content/`. It is
bundled with the app, so it works offline and costs nothing to serve. Content
uses stable string ids (`v:`, `g:`, `k:`, `kana:`, `s:`, `sc:`, `m:`). User rows
refer to content by these ids. See ADR 0002.

**User data** lives in the tables listed in `SYNC_TABLES` (engine/src/types.ts).
Every row extends `SyncRow`: a client-generated UUID, `user_id`, `created_at`,
`updated_at`, `rev` and `deleted_at`.

Mastery is tracked per **(item, skill)** in `review_schedule`. The skills are
`reading`, `listening`, `recall`, `written_production`, `spoken_production`,
`grammar_application` and `handwriting`. Recognising an item never counts as
being able to produce it.

`review_events` is an **append-only** log and the source of truth for
scheduling. `review_schedule` is a cache that can be rebuilt by replaying events
through FSRS. This is why a sync conflict on scheduling state cannot lose
progress: merge the events, then replay.

## Sync protocol (local-first)

1. Every write goes to IndexedDB first and adds an entry to a local `outbox`.
   The UI shows the number of unsynced changes.
2. **Push:** the outbox is sent through the RPC `sync_push(table, rows)`. The
   server sets `user_id = auth.uid()`, sets `updated_at = now()` and increments
   `rev`. A mutable row is accepted only when its base `rev` matches the server's
   `rev`. Otherwise the row is returned as a **conflict** and nothing is
   overwritten.
3. **Pull:** for each table, the client fetches rows where `updated_at` is later
   than its saved cursor, and applies them to IndexedDB.
4. **Conflicts:** append-only tables (`review_events`, `handwriting_attempts`)
   cannot conflict. For `review_schedule`, events are merged and the schedule is
   recomputed. For other mutable rows, the newer server version is kept and the
   local version is saved to `conflicts` for the user to review. Nothing is ever
   dropped silently.
5. Signed-out or offline use works fully. Data is tagged with a local
   placeholder user and claimed on first sign-in.

## Security

- Every user-owned table has RLS enabled, with policies that check
  `user_id = (select auth.uid())` for each operation, granted `to authenticated`.
- Only the publishable (anon) key ships in the frontend. The secret key is never
  used in client code or committed.
- `user_id` is never taken from the client. Triggers and RPCs set it from
  `auth.uid()`.
- RLS is covered by SQL tests in `backend/supabase/tests/`.

## Runtime principles

- Routine logic (scheduling, exercise generation, answer checking, parsing) is
  deterministic and runs locally.
- Claude helps at **development time** (writing content, reviewing it,
  generating practice sentences labelled `provenance: 'generated'`). It is not
  called during app use.
- Every sentence shows where it came from (authentic, human-written or
  generated). Generated text is never presented as a quote.
- Coverage figures are labelled as *estimates*, not as measured comprehension.

## Deployment

- `main` → GitHub Actions → `pnpm build` → GitHub Pages at
  `https://dswya.github.io/shizen/`. Vite `base` is `/shizen/`.
- The SPA uses a `404.html` copy of `index.html` as a fallback for deep links.
- Build-time env: `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, both
  public values, stored as Actions variables.

Decision records live in `docs/decisions/`.
