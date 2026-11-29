# SHIZEN platform research

All facts verified on 2026-11-29 unless noted. Versions come from the npm registry (`registry.npmjs.org/<pkg>/latest`). Action versions come from the GitHub releases API.

## Decisions that depend on this

1. **GitHub Pages on GitHub Free requires a PUBLIC repo.** Pages from private repos needs GitHub Pro (or Team/Enterprise). Even then the *site* is public: truly private Pages sites need an org on Enterprise Cloud. Either way the repo must hold no secrets, and the deployed site can be reached by anyone with the URL. The Supabase publishable key is safe to ship. Security comes from RLS, not from hiding the URL. Source: https://docs.github.com/en/get-started/learning-about-github/githubs-plans
2. **Supabase Free pauses a project after about 7 days without enough DB activity.** You get a warning email about a week before. A paused project can be restored from the Dashboard for up to 1 year. For a single-user app that may go unused for over a week, plan for one of these:
   - a scheduled GitHub Actions "keep-alive" query (a few requests/day is "typically enough", not guaranteed);
   - accepting pauses and resuming manually;
   - Pro plan (never pauses).
   Local-first storage means the app should still work offline or while paused, and sync should tolerate a paused or unreachable backend. Source: https://supabase.com/docs/guides/platform/free-project-pausing
3. **Free has no automatic backups**, and log retention is 1 day. Plan a periodic export, such as a local JSON/IndexedDB export, or `pg_dump` against the connection string. Source: https://supabase.com/pricing
4. **Built-in SMTP sends only 2 auth emails per hour, project-wide.** Magic links and OTP are fine for one user, but repeated testing will hit the limit quickly. Mitigations:
   - prefer email+password, or OTP codes with long sessions;
   - configure custom SMTP if needed.
   Source: https://supabase.com/docs/guides/auth/rate-limits
5. **Legacy `anon`/`service_role` keys are deprecated "in early 2027".** Use `sb_publishable_...` in the client from day one. Never put an `sb_secret_...` key in the repo or CI-built bundle. Source: https://supabase.com/docs/guides/api/api-keys
6. **No Docker means no local Supabase stack and no `supabase test db`.** On Windows, `supabase start` needs a Docker-compatible runtime. The experimental native runtime is Linux/macOS only. `test db` runs `pg_prove` in a container. `db pull`/`diff`/`dump` also use containers. `link` and `db push` talk to the remote database. Options for RLS tests:
   - start Docker Desktop when testing;
   - run tests in GitHub Actions (ubuntu runner has Docker);
   - point `supabase test db --remote` at a separate test project. Docker may still be needed for `pg_prove`.
   Sources: https://supabase.com/docs/guides/local-development/cli/getting-started, https://supabase.com/docs/reference/cli/supabase-test-db
7. **Supabase CLI v3 flag changes:** `--linked`, `--db-url`, `--project-ref` and `--local` are deprecated in v3 and removed in v4. Use `--remote[=<ref|branch|url>]`. Write scripts with `--remote` now. Source: https://supabase.com/docs/reference/cli/supabase-db-push
8. **Project-site subpath (`/REPO/`)** affects three things:
   - Vite `base`;
   - the router `basename`;
   - the PWA `scope`/`start_url`.

   The Supabase redirect URL must also be the full `https://USER.github.io/REPO/...` path. Pages has no rewrites, so deep links need a `404.html` copy of `index.html`, or a HashRouter. See §1.
9. **TypeScript 7.0 (native Go compiler) is `latest`** but ships with **no programmatic API**; the new API is promised in 7.1. typescript-eslint and similar tools still need TS 6 side by side via `@typescript/typescript6`. Pick one:
   - TS 7 `tsc` for type-checking, plus TS 6 for lint tooling;
   - pin TS 6.x.
   Source: https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/
10. **ts-fsrs v6 has a new API and defaults to the FSRS-7 model.** It uses 34 weights instead of 21, and its state adds `stabilityFast`. Card fields are camelCase (`dueAt`, `lastReviewAt`), and `elapsed_days` is removed. The DB schema for cards/review logs should follow the v6 shapes. Source: https://open-spaced-repetition.github.io/ts-fsrs/guide/migration
11. **Japanese tokenizer dictionary weight:** the lindera IPADIC dictionary zip is about 10.5 MB, and UniDic is about 46 MB. kuromoji's dictionary is about 17 MB unpacked. Load it lazily and cache it (the service worker, or lindera's OPFS helper). Do not precache it in the PWA app shell.
12. **Node 24.21 is OK for everything.** The strictest requirements are ts-fsrs 6 (Node >= 24) and vitest 5 (Node ^22.12 || ^24 || >= 26). Use Node 24 in CI as well.

---

## 1. GitHub Pages

- **Plan availability:** on GitHub Free for personal accounts, Pages is available "in public repositories" only. GitHub Pro adds Pages for private repos. Publishing a site *privately* (access-controlled) needs an organization on GitHub Enterprise Cloud. Source: https://docs.github.com/en/get-started/learning-about-github/githubs-plans (verified 2026-11-29)
- **Limits** (source: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits, verified 2026-11-29):
  - Published site size: at most 1 GB.
  - Source repo: 1 GB recommended limit.
  - Bandwidth: soft limit of 100 GB/month.
  - Builds: soft limit of 10/hour. This **does not apply to custom GitHub Actions workflows**.
  - Deployment timeout: 10 minutes.
- **Setup:** go to Settings, then Pages, then Build and deployment, and set Source to **GitHub Actions**. Source: https://vite.dev/guide/static-deploy (verified 2026-11-29)
- **Official Vite workflow (current major versions):**
  - `actions/checkout@v7`: latest v7.0.1, 2026-07-20
  - `actions/setup-node@v7`: latest v7.1.0
  - `actions/configure-pages@v6`: latest v6.0.0
  - `actions/upload-pages-artifact@v5`: latest v5.0.0, with `path: ./dist`
  - `actions/deploy-pages@v5`: latest v5.0.1, 2026-09-01
  - `pnpm/action-setup@v6`: latest v6.1.1. Not in the Vite docs, but needed for pnpm.

  The Vite docs pin these actions by SHA with a `# vN` comment.
  - Permissions: `contents: read`, `pages: write`, `id-token: write`.
  - Concurrency: group `pages`.
  - Environment: `github-pages`, with `url: ${{ steps.deployment.outputs.page_url }}`.

  Sources: https://vite.dev/guide/static-deploy and the GitHub releases API (verified 2026-11-29).
- **Vite `base`:** set `base: '/<REPO>/'` for `https://<USER>.github.io/<REPO>/`. Use `'/'` for a user site or a custom domain. Source: https://vite.dev/guide/static-deploy (verified 2026-11-29)
- **SPA routing:** Pages serves `404.html` from the publishing source for nonexistent paths. There is no rewrite/`_redirects` support. Source: https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-custom-404-page-for-your-github-pages-site (verified 2026-11-29)

  Options:
  - **(a) `404.html` fallback.** Copy `dist/index.html` to `dist/404.html` post-build, with `createBrowserRouter(routes, { basename: import.meta.env.BASE_URL })`. URLs stay clean, but deep-link loads come back with HTTP status 404 (GitHub doesn't document the status; this is commonly observed). That status is harmless for a personal app.
  - **(b) `createHashRouter`.** No 404 hack is needed, and Supabase redirect URLs are simpler. However, Supabase's implicit auth flow puts tokens in the URL `#` fragment, which clashes with hash routing. Use the PKCE flow (`?code=`) or OTP codes if you choose HashRouter.

  Recommendation: BrowserRouter with a `404.html` copy, plus PKCE.

  React Router's SPA guidance says only that "you'll need to configure your host to direct all URLs to the index.html". Source: https://reactrouter.com/how-to/spa (verified 2026-11-29)

## 2. Supabase

### Free tier (source: https://supabase.com/pricing, verified 2026-11-29)
- DB: 500 MB per project.
- MAU: 50,000.
- Egress: 5 GB, plus 5 GB cached.
- File storage: 1 GB.
- Edge Function invocations: 500k.
- Realtime: 200 concurrent connections and 2M messages/month.
- Log retention: 1 day.
- **No automatic backups.**
- **2 active free projects.** Paused projects do not count toward the quota. Source: https://supabase.com/docs/guides/platform/billing-faq
- **Credit card:** none of the official pages fetched says whether a card is needed for Free. The billing FAQ only says "We accept credit card payments only." *Unverified;* commonly reported as not required.
- **Pausing** (source: https://supabase.com/docs/guides/platform/free-project-pausing, verified 2026-11-29):
  - Trigger: "insufficient user database activity over the past week".
  - Warning: an email about 1 week before pausing, and another on pause.
  - To avoid it, visit the Dashboard or generate API/DB activity ("a few user requests per day ... typically enough"), or upgrade to Pro.
  - To restore, use Dashboard, then the project, then **Resume project**. The window is **1 year**; the 90-day rule from a 2024 changelog is superseded. After 1 year, you can download the backup and migrate it to a new project.

### API keys (source: https://supabase.com/docs/guides/api/api-keys, verified 2026-11-29)
- `sb_publishable_...` keys are for browsers and apps. They map to the `anon` role, or to `authenticated` with a user session.
- `sb_secret_...` keys are for servers and Edge Functions. They map to `service_role` and bypass RLS. They are rejected (401) for browser User-Agents.
- Legacy JWT `anon`/`service_role` keys are being deprecated "in early 2027". Both systems work until the legacy keys are disabled in the dashboard.
- Publishable and secret keys are **not JWTs**. Send them in the `apikey` header, never as `Authorization: Bearer`. supabase-js handles this.
- supabase-js: use `createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)` with the publishable key as the second argument. No minimum version is documented; current is 2.119.2. Source: https://supabase.com/docs/reference/javascript/initializing
- Auth client options: `auth.persistSession`, `auth.autoRefreshToken`, `auth.detectSessionInUrl`, `auth.flowType` (`'pkce'` or `'implicit'`), `auth.storage`.

### Auth for a single user on a static site
- **Email magic link / OTP** (source: https://supabase.com/docs/guides/auth/auth-email-passwordless, verified 2026-11-29):
  - Call `signInWithOtp({ email, options: { emailRedirectTo, shouldCreateUser: false } })`. Set `shouldCreateUser: false` after the user exists, to block strangers from signing up.
  - To send a 6-digit code instead of a link, edit the Magic Link template to include `{{ .Token }}`, then call `verifyOtp({ email, token, type: 'email' })`. No redirect is needed, so this avoids GitHub Pages redirect issues entirely.
  - Cooldown: 60 s between requests per user. Expiry: 1 h by default.
  - PKCE flow: use a template link to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`, then call `verifyOtp({ token_hash, type: 'email' })`.
- **Email + password:** works too. Disable public sign-ups in Auth settings after creating the one account. No email is sent per sign-in.
- **Redirect URLs** (source: https://supabase.com/docs/guides/auth/redirect-urls, verified 2026-11-29):
  - Set Site URL to `https://USER.github.io/REPO/`.
  - Add these to Redirect URLs: `https://USER.github.io/REPO/**` and `http://localhost:5173/**`.
  - Wildcards: `*` stops at `.` and `/`, while `**` matches anything. Exact paths are recommended in production.
  - `emailRedirectTo`/`redirectTo` must match the list.
  - When using `redirectTo`, replace `{{ .SiteURL }}` with `{{ .RedirectTo }}` in templates.
- **Rate limits** (source: https://supabase.com/docs/guides/auth/rate-limits, verified 2026-11-29):
  - Built-in SMTP: **2 emails/hour, project-wide**. Custom SMTP lifts this.
  - OTP, magic link, signup confirm and password reset: 60 s cooldown per user.
  - `/signup`, `/otp`, `/magiclink`, etc.: 30 requests per 5 minutes per IP.
  - `/verify`: 30 requests per 5 minutes per IP.
  - `/token` (refresh): 150 requests per 5 minutes per IP.

### RLS best practices (source: https://supabase.com/docs/guides/database/postgres/row-level-security, verified 2026-11-29)
- Write `(select auth.uid())` rather than bare `auth.uid()`. Postgres then runs it once as an initPlan and caches it per statement, instead of evaluating it per row.
- Always add `to authenticated`. Without a role, a policy applies to `public`, which includes `anon`.
- Write **one policy per operation**:
  - SELECT: `using`.
  - INSERT: `with check`.
  - UPDATE: both `using` and `with check`, so the user can't reassign `user_id`. UPDATE also needs a matching SELECT policy.
  - DELETE: `using`.
  - Avoid `for all`.
- Add a btree index on `user_id`, or on whatever column a policy filters on. The column must lead the index.
- `enable row level security`, then `revoke all ... from anon, authenticated`, then grant only what each role needs.
- Never use `or auth.uid() is null` branches.
- Example:
  ```sql
  create policy "own rows update" on cards for update to authenticated
    using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
  ```
- Default `user_id uuid not null default auth.uid() references auth.users`. This is common practice; the RLS page shows only the policy side.

### Testing RLS
- Put pgTAP tests in `supabase/tests/*.sql`, then run `supabase test db`.
- To simulate users, use `set local role authenticated;` and `set local "request.jwt.claims" ...`.
- `test db` "Runs `pg_prove` in a container", so Docker is needed.
- Use `--remote[=<ref|branch|url>]` to target a remote DB. `--linked`/`--db-url`/`--local` are deprecated in v3.
- The documented CI pattern is `supabase start && supabase test db` on a runner with Docker.
- Sources: https://supabase.com/docs/guides/local-development/testing/overview and https://supabase.com/docs/reference/cli/supabase-test-db (verified 2026-11-29)

### CLI without Docker (Supabase CLI 3.4.0, latest on npm 2026-11-24)
- **`supabase link <project-ref>`:** needs a login (`supabase login`, or the `SUPABASE_ACCESS_TOKEN` env var). The DB password is optional, via a prompt or `SUPABASE_DB_PASSWORD`, and is stored in the OS credential store. Source: https://supabase.com/docs/reference/cli/supabase-db-push (CLI reference, verified 2026-11-29)
- **`supabase db push`:** use `--dry-run`, `--include-all`, `--remote`, `-p/--password`, `--yes`. The prompt defaults to No, and agent or non-interactive runs need `--yes`. The docs do not say it needs Docker; only `db pull` is documented as needing it. A community report says `db push` works without Docker. *Verify on first use.*
- **Needs Docker:** `db pull`, `db diff` and `db dump` (container Postgres or `pg_dump`), and `test db`.
- **`supabase start`:** needs a container runtime: Docker Desktop on Windows, or a compatible one such as Podman or Rancher Desktop. The experimental native runtime is Linux and macOS (Apple silicon) only. `supabase init` creates local files only. Source: https://supabase.com/docs/guides/local-development/cli/getting-started (verified 2026-11-29)
- Workflow without Docker: write migrations by hand with `supabase migration new <name>` (creates a file only), then `supabase db push --remote`. Run pgTAP in CI or with Docker started on demand.

## 3. Library versions and breaking-change notes (npm `latest`, verified 2026-11-29)

| Package | Version | Published | Notes |
|---|---|---|---|
| react / react-dom | 19.3.1 | 2026-10-14 | `@types/react` 19.3.3 |
| vite | 8.4.0 | 2026-11-26 | Node ^20.19 or >=22.12 |
| @vitejs/plugin-react | 6.3.0 | 2026-11-09 | requires Vite 8 |
| typescript | 7.0.2 | 2026-07-08 | native compiler; `beta` is 7.1.0-beta |
| tailwindcss / @tailwindcss/vite | 4.3.5 | 2026-11-06 | plugin peer: Vite 5–8 |
| @supabase/supabase-js | 2.119.2 | 2026-11-19 | engines Node >= 22 |
| vitest | 5.1.2 | 2026-11-25 | Vite >= 6.4, Node ^22.12 / ^24 / >= 26 |
| @playwright/test | 1.65.1 | 2026-11-13 | Node >= 20 |
| vite-plugin-pwa | 2.0.0 | 2026-10-03 | peer Vite 3–8; workbox 7.4.1 |
| react-router | 8.5.3 | 2026-11-24 | React >= 19.2.7, Node >= 22.22 |
| ts-fsrs | 6.0.1 | 2026-11-22 | Node >= 24; FSRS-7 default |
| dexie | 4.4.7 | 2026-10-19 | actively maintained |
| lindera-wasm | 7.1.0 | 2026-11-28 | tokenizer; dictionary loaded at runtime |
| kuromoji | 0.1.2 | 2018-03-19 | unmaintained |
| wanakana | 5.3.1 | 2023-11-20 | still latest; repo active (pushed 2026-06) |
| recharts | 3.11.3 | 2026-11-29 | React 16–19 peer |
| uplot | 1.6.32 | 2025-03-14 | framework-agnostic |
| @visx/xychart | 4.0.0 | 2026-06-11 | React 18/19 peer |
| supabase (CLI) | 3.4.0 | 2026-11-24 | |

Source for the whole table: https://registry.npmjs.org/ (verified 2026-11-29)

### Notes per package
- **Vite 8** (source: https://vite.dev/guide/migration, verified 2026-11-29):
  - Rolldown and Oxc replace Rollup and esbuild. Lightning CSS is the default CSS minifier.
  - `build.rollupOptions` is renamed to `build.rolldownOptions`, and `esbuild` options become `oxc` (the old names are deprecated).
  - The object form of `manualChunks` is removed; use `codeSplitting`.
  - Default targets: Chrome/Edge 111, Firefox 114, Safari 16.4.
- **@vitejs/plugin-react 6:** Babel is removed and React Refresh now goes through Oxc. The `babel` option is gone. For the React Compiler, use `@rolldown/plugin-babel` with `reactCompilerPreset()`. Vite 8 is required. Source: https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react/CHANGELOG.md (verified 2026-11-29)
- **TypeScript 7.0** (source: https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/, verified 2026-11-29):
  - Go-native, with 8 to 12x faster builds.
  - New defaults: `strict` on, `module: esnext`, `types: []`. List `"types": ["vite/client"]` explicitly.
  - Now errors: `target: es5`, `baseUrl`, `moduleResolution: node10/classic`, `downlevelIteration`.
  - **No JS API in 7.0.** typescript-eslint should use TS 6 via `"typescript6": "npm:@typescript/typescript6@^6"` side by side.
- **Tailwind v4** (source: https://tailwindcss.com/docs/installation/using-vite, verified 2026-11-29):
  - Install `tailwindcss @tailwindcss/vite`, then add `plugins: [tailwindcss()]` in `vite.config.ts`, then put `@import "tailwindcss";` in the CSS.
  - **No `tailwind.config.js`.** Configuration is CSS-first, using `@theme` blocks for tokens.
- **supabase-js 2.119:** still the v2 line. Engines require Node >= 22. It accepts the publishable key directly.
- **Vitest 5** (source: https://vitest.dev/guide/migration, verified 2026-11-29):
  - Requires Vite >= 6.4 and Node >= 22.12.
  - `clearMocks` defaults to true.
  - `vi.mock` and `vi.hoisted` must be at the top level.
  - Unawaited async assertions fail the test.
  - Config files are no longer searched for in parent directories.
  - Coverage output moves to `.vitest/`.
  - Browser mode: locators match exactly by default, and `toHaveTextContent` is now strict (use `toMatchTextContent` for partial matches).
  - Use `fake-indexeddb` or happy-dom/jsdom for Dexie tests. This is general practice, not from the migration page.
- **vite-plugin-pwa 2.0.0:** the only flagged breaking change is allowing `@vite-pwa/assets-generator` ^2 as a peer. Workbox is 7.4.1. Set `base`/`scope`/`start_url` to `/REPO/`. Use `registerType: 'autoUpdate'` or the prompt pattern. Source: https://github.com/vite-pwa/vite-plugin-pwa/releases/tag/v2.0.0 (verified 2026-11-29)
- **React Router 8** (v8.0.0, 2026-06-17; source: https://github.com/remix-run/react-router/blob/main/CHANGELOG.md, verified 2026-11-29):
  - **`react-router-dom` is removed.** Import from `react-router`, and import `RouterProvider` from `react-router/dom`.
  - Packages are ESM-only.
  - Requires React >= 19.2.7, Node >= 22.22 and Vite 7+.
  - Middleware is always on, and all `future.v8_*` flags are now the default.
  - For SHIZEN, use **Data mode** (`createBrowserRouter` + `RouterProvider`) rather than Framework mode. It is a plain Vite SPA, so GitHub Pages needs nothing more. Framework mode `ssr:false` would also work, but adds `@react-router/dev`.
- **ts-fsrs 6.0.1** (sources: https://github.com/open-spaced-repetition/ts-fsrs, https://github.com/open-spaced-repetition/ts-fsrs/blob/main/packages/fsrs/README.md, https://open-spaced-repetition.github.io/ts-fsrs/guide/migration, verified 2026-11-29). Supports ESM, CJS and UMD; Node >= 24.
  ```ts
  import { DefaultScheduler, Rating } from 'ts-fsrs'
  const scheduler = await DefaultScheduler({ version: 'FSRS-7', desiredRetention: 0.9,
    enableShortTerm: true, learningSteps: ['1m','10m'], relearningSteps: ['10m'],
    enableFuzz: false, maximumInterval: 36500 })
  const card = scheduler.newCard({ now })               // was createEmptyCard(now)
  const preview = scheduler.preview({ card, now })      // was f.repeat(card, now); iterable, select by .grade
  const { card: next, revlog } = scheduler.review({ card, grade: Rating.Good, now }) // was f.next(...)
  scheduler.rollback({ card, revlog }); scheduler.forget({ card, now })
  scheduler.model.forgettingCurve(card, elapsedDays)    // retrievability 0..1
  ```
  - Field renames:

    | v5 | v6 |
    |---|---|
    | `due` | `dueAt` |
    | `last_review` | `lastReviewAt` (nullable) |
    | `scheduled_days` | `scheduledDays` |
    | `learning_steps` | `learningStep` |
    | `elapsed_days`, `last_elapsed_days` | removed |
    | log `review` | `reviewTime` |
    | result `{card, log}` | `{card, revlog}` |

  - New `scheduleStatus` field: `new`, `learning` or `review`.
  - FSRS-7 state is `stability`, `stabilityFast` and `difficulty`, with 34 weights. FSRS-6 uses 21 weights and is still available via `FSRS6Model` from `ts-fsrs/models/fsrs-6`.
  - Config renames:

    | v5 | v6 |
    |---|---|
    | `w` | `weights` |
    | `request_retention` | `desiredRetention` |
    | `maximum_interval` | `maximumInterval` |
    | `enable_fuzz` | `enableFuzz` |

  - `clearStatsOnForget` defaults to true.
  - `fsrs()`, `createEmptyCard` and `generatorParameters` are legacy. Some are still exported, but the docs say not to use them.
  - `Rating` keeps Again, Hard, Good and Easy. The `State` enum is replaced by `scheduleStatus` in the v6 docs.
- **Dexie 4.4.7:** current and active (repo pushed 2026-11-28). It fits a local-first store with a sync queue. Source: https://registry.npmjs.org/dexie
- **Japanese tokenizer** (sources: https://registry.npmjs.org/lindera-wasm, https://github.com/lindera/lindera/releases, verified 2026-11-29):
  - **kuromoji 0.1.2:** last published 2018; the repo was last pushed 2023-11. It is effectively unmaintained. The package is 41 MB unpacked, including the dictionary. The fork `@patdx/kuromoji` 1.0.4 (2024-11) is about 17.9 MB.
  - **lindera-wasm 7.1.0** (Rust; released 2026-11-28, actively maintained): **recommended.**
    - wasm-pack `web` target; call `await __wbg_init()` first.
    - The dictionary is loaded at runtime from bytes, or via the `lindera-wasm/opfs` helpers (`downloadDictionary`, `loadDictionaryFiles`, `loadDictionaryFromBytes`).
    - Build with `TokenizerBuilder` and `Mode.normal()`, then call `tokenize()`. Tokens carry `surface`, `byteStart`, `byteEnd` and `details[]`.
    - Vite needs `optimizeDeps.exclude: ['lindera-wasm']`.
    - Dictionary zips (v7.1.0): **IPADIC 10.5 MB**, UniDic 46.4 MB, IPADIC-NEologd 141.6 MB.
    - The older embedded-dictionary package `lindera-wasm-ipadic-web` 2.3.4 is 17.8 MB unpacked; the dictionary-less `lindera-wasm-web` is 5.3.0.
    - Plan: self-host the IPADIC zip in the Pages site (well under the 1 GB limit) and lazy-load it into OPFS on first use. GitHub release downloads redirect cross-origin, and CORS for browser fetch has not been verified.
  - **sudachi:** `sudachi-wasm333` 1.0.4 (2026-04) is a small community package. Sudachi dictionaries are much larger. Not recommended.
- **WanaKana 5.3.1:** last published 2023-11, still current. Stable, small and dependency-free. Use `toKana`, `toHiragana`, `toRomaji`, `isKana`, and `bind()` for IME-style inputs. Source: https://registry.npmjs.org/wanakana

## 4. Charting (verified 2026-11-29; sizes from https://bundlephobia.com/api/size)

- **uPlot 1.6.32:** about 51 KB minified, **about 22 KB gzip**. Canvas-based and very fast. It has no React wrapper of its own; mount it with a small `useEffect`. It has no new release since 2025-03, but it is stable. **Recommended** for review-count and retention time-series.
- **Recharts 3.11.3:** about 661 KB minified, **about 178 KB gzip** for the full package. Tree-shaking reduces this in practice. Its declarative React API supports React 19, and it is very active (released 2026-11-29). Use it if developer speed matters more than bundle size. Lazy-load the stats route either way.
- **@visx 4.0.0** (xychart, 2026-06): modular D3 primitives that support React 18 and 19. Bundle size depends on which modules you import. It takes more code to use.
- Recommendation: uPlot, or Recharts lazy-loaded behind the Stats route. Keep charts out of the PWA's critical precache path.
