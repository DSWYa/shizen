# SHIZEN: instructions for Claude sessions and agents

Read `ARCHITECTURE.md` and `PROJECT_STATUS.md` before changing anything. The
full product brief is in `docs/BRIEF.md`.

## Ground rules
- **Data contracts** live in `engine/src/types.ts`. Do not change them without
  the lead's agreement. If you need a change, describe it in your report.
- **Stay in your scope.** Only edit the paths your task assigns you. Shared
  files (`package.json`, `pnpm-workspace.yaml`, `frontend/src/app/routes.tsx`,
  `vite.config.ts`, the CI workflow) belong to the lead. Note any changes you
  need there instead of making them.
- `engine/` is pure TypeScript. No DOM, no network, no React. Everything in it
  needs Vitest tests.
- No secrets in git. Only `VITE_SUPABASE_URL` and
  `VITE_SUPABASE_PUBLISHABLE_KEY` may appear in frontend code.
- Never commit media files, generated clips or user data. `media/` and
  `generated/` are gitignored.
- No mockups passed off as finished work. No fake progress numbers. No buttons
  that do nothing. If something isn't built yet, say so in the UI.
- Japanese content: mark every register (casual, polite, rough, anime…). Never
  present generated sentences as authentic quotes. Don't use unnatural textbook
  sentences.
- No hearts, XP, streak penalties or punishment for missed days.

## Commands (run from the repo root)
- `pnpm install`
- `pnpm dev`: frontend at http://localhost:5173/shizen/
- `pnpm test`: Vitest across the workspace
- `pnpm typecheck`
- `pnpm build`
- Supabase CLI: `npx supabase <cmd>` from `backend/`. The project is linked.
  Never run `db reset --linked`, `db push` or any destructive remote command
  without the lead's approval.

## Conventions
- TypeScript strict mode. Named exports. Prefer small pure functions.
- File names: `kebab-case.ts`. React components: `PascalCase.tsx`.
- Tests live next to the code as `*.test.ts`.
- Commit messages: imperative mood, with a scope prefix, e.g.
  `engine(reviews): add event replay`.
