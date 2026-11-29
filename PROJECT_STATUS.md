# SHIZEN project status

_Last updated: 2026-11-29 by the lead (Claude)_

## Current phase
**Phase 0 is done; Phase 1 (hosted foundation) is in progress.** Curriculum and
media research is running in parallel.

## Done
- Environment checked: Git 2.55, gh (logged in as DSWYa), Node 24.21, pnpm
  11.24, Python 3.14, uv 0.13, FFmpeg 8.1, Docker 29.5 (daemon not running),
  Supabase CLI 3.4 through npx (logged in).
- No earlier Japanese study data found on this PC (searched AI Projects and the
  Anki folders).
- Platform research written to `docs/research/platform.md`.
- Repo scaffold: pnpm workspace (`frontend`, `engine`), Vite 8, React 19.3,
  TS 7, Tailwind 4, PWA plugin, Dexie, supabase-js, ts-fsrs 6, Vitest 5 and
  Playwright.
- Shared contracts in `engine/src/types.ts`. Architecture in `ARCHITECTURE.md`.
  ADRs 0001–0003.
- Deploy workflow: `.github/workflows/deploy.yml`.

## In progress
| Workstream | Owner | Scope (paths) | Branch |
|---|---|---|---|
| A: Frontend & UI | agent | `frontend/src/app`, `components`, `styles`, features `home`, `progress`, `settings` (UI), `vocabulary` | `ws/ui` |
| B: Learning engine & content | agent | `engine/src/learning`, `engine/src/exercises`, `content/` | `ws/engine-learning` |
| C: Media & immersion | agent | `engine/src/media`, `scripts/media`, `frontend/src/features/media` | `ws/media` |
| D: SRS & assessment | agent | `engine/src/reviews`, `frontend/src/features/review` | `ws/srs` |
| E: Supabase & sync | agent | `backend/`, `frontend/src/services/{db,sync}`, `features/auth` | `ws/backend` |
| F: Research & curriculum | agent | `MEDIA_WISHLIST.md`, `docs/research/curriculum.md` | (main, docs only) |

## Blockers and owner actions
- **Supabase project:** the owner has an old project ("DSWYa's Project", a trip
  planner schema) that can be wiped. The lead will confirm before running
  anything destructive.
- After the first deploy, the owner needs to set the Actions variables
  `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (the lead can do this
  with gh once the key is known).

## Architecture decisions
- ADR 0001: local-first PWA on GitHub Pages and Supabase. Public repo, RLS,
  keep-alive ping, JSON export.
- ADR 0002: curriculum lives as static JSON content with stable ids.
- ADR 0003 (proposed): tokenizer is lexicon longest-match in the browser, plus
  optional lindera-wasm, plus SudachiPy locally.
- Auth: email + password and email OTP codes. The built-in SMTP allows only
  2 emails per hour, so magic links are avoided.

## Next priorities
1. Integrate the workstreams and deploy the first milestone: a live site with
   auth and saving and loading data.
2. Seed content for milestones 1–2 and the kana set.
3. Daily lesson flow (Phase 3) on top of the engine.
