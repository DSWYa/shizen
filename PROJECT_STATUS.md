# SHIZEN project status

_Last updated: 2026-11-29 by the lead (Claude)_

## Current phase
**Phase 3 (daily learning) is built.** Learn runs the full lesson loop in three modes. Items it introduces enter the review schedule. Kana handwriting (/learn/kana) and conversation scenarios (/learn/talk, typed or spoken) are live.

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
- Supabase: the old trip-planner project was wiped on 2026-11-29 with the owner's
  explicit approval (no backup, at the owner's choice). SHIZEN migrations are applied and the
  pgTAP RLS suite (291 tests) passes in CI. Anonymous access is denied.
- **Owner:** create your account in the app, then turn off sign-ups in the Supabase dashboard.
- Free-plan limit: no custom email templates, so sign-in is by password or email link.

## Architecture decisions
- ADR 0001: local-first PWA on GitHub Pages and Supabase. Public repo, RLS,
  keep-alive ping, JSON export.
- ADR 0002: curriculum lives as static JSON content with stable ids.
- ADR 0003 (proposed): tokenizer is lexicon longest-match in the browser, plus
  optional lindera-wasm, plus SudachiPy locally.
- Auth: email + password (main method), plus a PKCE email link. The Free plan blocks custom
  templates, so OTP codes are unavailable. The built-in SMTP allows 2 emails per hour.

## Known gaps (2026-11-29)

- 2026-11-30 (overnight): **Media server and scene lessons.**
  - `shizen-media serve` (desktop shortcut "SHIZEN media server", `pnpm media:serve`) serves media/ to the app: episode list (key needed), signed expiring file links, range requests. It binds to 127.0.0.1; the phone goes through Tailscale (docs/MEDIA_SERVER.md). A watcher processes new episodes every 5 min. The app pairs via a #fragment link, imports new episodes on start, links hand-imported ones by line timings (progress kept), and streams video and real-line audio from the server (local_key `server:<id>`, no schema change). Supabase stays for progress. Tested end to end in the dev app on this PC; the phone path (Tailscale) is untested.
  - Lessons are built around one scene (a real line, else an example sentence): listen cold → Japanese → meaning → breakdown of every word (course words, particles and endings with usual uses and register, JMdict words) → recall practice → ear training on 4–10 other real lines with the same words → gap-fill in real lines → your own sentences with "experiment" prompts and real model lines → hear the scene again. Grammar is only taught from the scene when the sentence was written for it; endings like よ/って/けど are shown as hints. Design from docs/research/LEARNING_RESEARCH.md.
  - Not built: feedback on free sentences (self-check only), audio-first review cards from real lines, ear-training results feeding the SRS.

- Listen plays real lines from the learner's episodes (lesson audio: a ~9 MB Japanese-track .m4a per episode, stored device-only). Confirmed by the owner in Opera GX on 2026-11-30. The device's Japanese voice is a fallback; this PC has none. Generated example sentences have no real recording. 133 of 314 active words have a real line; MEDIA_WISHLIST.md lists shows that fill the gaps.
- Lessons open with a real 1–8 s clip from the learner's imported media when a new word appears in it. Otherwise they fall back to generated sentences read by device TTS. Clips play on the PC only. Lines are translated when the release has English text subtitles (matched by time, labelled as adapted subtitles). Image-based subtitle tracks (DVD/PGS) aren't read. Words outside SHIZEN's list show a JMdict meaning (EDRDG, CC BY-SA 4.0, credited in the UI and Settings), picked by dictionary form and reading, so it can pick the wrong sense. Imported episodes keep their tokenizer morphemes and re-link themselves when the course grows.
- Conversations use 5 scripted scenarios with fixed partner lines. The rule-based checker knows a few phrasings per turn, so the learner can count their own reply. Voice input uses the browser's speech recognition (not in Firefox) and transcribes only, with no pronunciation scoring. Conversation turns aren't fed into the SRS yet.
- Kana handwriting is self-graded. Stroke order isn't checked (it would need KanjiVG stroke data, which is CC BY-SA).
- The produce step is self-checked: free sentences aren't auto-corrected.
- Content covers milestones 1–6 (333 words, 54 grammar points, 796 generated sentences, 13 scenarios, 208 kana). Milestones 5–6 add plain forms, casual speech, backchannels and character speech for recognition (俺様, ござる, だぜ, labelled anime/rough), plus invitations, days and times, and LINE-style messages. Across the owner's three episodes, 119 course words occur and 100 can open a lesson with a clip (before milestones 5–6: 66 and 52). No native speaker has reviewed it yet. Prices are taught with kanji numerals as separate tokens. Arabic-digit prices (3,980円) can't be linked to number words yet, and there's no number-reading drill. Sign reading (milestone 4, cd2) is measured by recall, because `reading` reviews only run in deep-dive mode.
- The main JS chunk is about 770 KB raw. Code-splitting supabase/ts-fsrs is a later optimisation.
- There is no screen yet for reviewing sync conflicts (the count is shown on the Account page).
- Contract requests from B are still open: document the `AnswerCheck` span offsets, `autoChecked`, `KanjiInfo.notes` and `Sentence` source.

## Next priorities
1. The owner imports the three processed episodes (Polar Bear Café 2, Soul Eater 1, Fire Force 1), using Jimaku Japanese subtitles synced to their releases. 66 curriculum words occur in them, and 52 can open a lesson with a clip.
2. Native-speaker review of the content, and milestones 7–10 (daily life, problems, opinions, natural conversation).
