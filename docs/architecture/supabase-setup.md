# Supabase setup (owner / lead checklist)

> **Status 2026-11-29:** done. The project `ujqmkdfarrfzyzwrzwaq` was wiped with the
> owner's approval (`db reset --remote`), and the three migrations are applied. Auth
> settings were pushed from `backend/supabase/config.jsonc`: site URL, redirect URLs,
> confirm-email off, minimum password length 8. The repo variables are set.
> Remaining owner steps: (1) create your account in the app, then (2) turn off
> "Allow new users to sign up" in the dashboard (Authentication → Sign In / Providers).
> Two empty leftover storage buckets (`avatars`, `whiteboard`) can be deleted in
> Dashboard → Storage. Deleting them through SQL is blocked, and the CLI cannot delete buckets.
>
> **Correction:** custom email templates are **not available on the Free plan**
> without custom SMTP. That means the 6-digit-code email below cannot be set up. The app
> offers **email + password**, plus an **email sign-in link** that uses the default
> template and must be opened in the same browser.

SHIZEN runs fully without Supabase. With no `VITE_SUPABASE_URL` /
`VITE_SUPABASE_PUBLISHABLE_KEY`, it works in local-only mode: data stays in the
browser and the Account page says that sync isn't set up. These steps turn on
sign-in and sync.

## 0. Pick the project (decide before anything else)

`backend/` is currently linked to a project that **still holds another app's
schema and migration history**. Applying SHIZEN's migrations there would mix
the two apps, and `db push` will complain about remote migrations that don't
exist locally. Two options:

- **Recommended:** create a new, empty Supabase project for SHIZEN (Free allows
  2 active projects) and re-link `backend/` to it.
- Or clear the old project. That deletes the other app's data, so the owner
  must approve it explicitly.

Note: the migrations create `public.profiles`. If the target project already
has a `profiles` table, the first migration fails. That is one more reason to
use a fresh project.

## 1. Apply the migrations (lead, after approval)

From `backend/`, with the CLI logged in and linked to the chosen project:

```sh
npx supabase db push --remote --dry-run   # review what will run
npx supabase db push --remote             # apply
```

The migrations are in `backend/supabase/migrations/`:

| File | Contents |
|---|---|
| `20261129080000_profiles.sql` | `private` schema, `profiles` table, trigger on `auth.users` |
| `20261129080100_sync_tables.sql` | the 11 synced tables, RLS policies, pull indexes, triggers (user_id forced, rev/updated_at server-side, append-only) |
| `20261129080200_sync_rpc.sql` | `sync_push(p_table, p_rows)` and `ping()` |

The pgTAP tests (`backend/supabase/tests/`) run in CI through
`.github/workflows/db-tests.yml` against a throwaway local stack. To run them
locally you need Docker: `npx supabase start` then `npx supabase test db`.

## 2. Auth settings (Dashboard → Authentication)

**URL Configuration**
- Site URL: `https://dswya.github.io/shizen/`
- Redirect URLs:
  - `https://dswya.github.io/shizen/**`
  - `http://localhost:5173/shizen/**`

**Sign In / Providers → Email**
- Enable the Email provider.
- **Confirm email: turn it OFF, at least while creating your account.** The
  built-in mailer sends only **2 emails per hour for the whole project**, so a
  confirmation email plus a couple of test codes uses up the limit. With it
  off, "Create account" signs you in straight away.
- After creating your account, turn **"Allow new users to sign up" OFF**. This
  matters more than email confirmation: with sign-ups off, strangers can't
  create accounts and use your quota. (RLS already stops them from reading
  your data either way.)
- Email OTP length: 6 (the default). Expiry: 3600 s is fine.

**Emails → Templates → Magic Link**
The app signs in with a **6-digit code**, not a link (links and GitHub Pages
redirects don't mix well). Edit the *Magic Link* template so it shows the code,
for example:

```html
<h2>Your SHIZEN sign-in code</h2>
<p>Enter this code in SHIZEN: <strong>{{ .Token }}</strong></p>
<p>It expires in one hour. If you didn't ask for it, ignore this email.</p>
```

Without `{{ .Token }}` in the template, the email contains only a link and the
code form can't be used.

The *Confirm signup* template can stay as it is. It uses `{{ .ConfirmationURL }}`,
which returns to `/shizen/auth` (PKCE flow), where the app finishes sign-in.

**Recommended later:** set up custom SMTP (Authentication → Emails → SMTP
Settings) if you'll use email codes regularly. It lifts the 2/hour limit.

## 3. Keys

Dashboard → Project Settings → **API Keys**:
- Copy the **Publishable key** (`sb_publishable_...`). This is the only key the
  frontend uses. It is public by design: RLS protects the data.
- **Never** copy a secret key (`sb_secret_...`) or the legacy `service_role` key
  into the repo, an Actions variable, or `.env` files that get committed.
- The project URL is `https://<project-ref>.supabase.co` (Project Settings → Data API).

## 4. GitHub repository variables

GitHub → repo → Settings → Secrets and variables → Actions → **Variables** tab
(not Secrets; these values are public and end up in the built JS):

| Name | Value |
|---|---|
| `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` |

`deploy.yml` passes both to `pnpm build`. `keepalive.yml` uses the same two
variables. Re-run the deploy workflow after setting them.

For local development, create `frontend/.env.local` (gitignored) with the same
two variables.

## 5. Keep-alive

Free projects pause after about 7 days of low activity.
`.github/workflows/keepalive.yml` calls the `ping()` RPC every 3 days (and can be
run by hand from the Actions tab). If the variables aren't set, it logs a notice
and exits successfully.

Caveats:
- GitHub turns off scheduled workflows in a public repo after 60 days with no
  repository activity. If that happens, re-enable the workflow from the Actions tab.
- Supabase only says a few requests a day is "typically enough". It isn't
  guaranteed. If the project pauses anyway, the app keeps working locally and
  shows a sync error. Resume the project from the Dashboard (possible for up to
  a year), and the next sync catches up.

## 6. Backups

Free has no automatic backups. See [backup.md](backup.md).

## 7. App start-up wiring (lead)

The services are idempotent and lazy, but sync and sign-in only start once
something calls them. Add this once in `frontend/src/main.tsx` (lead-owned):

```ts
import { initAuth } from './services/auth';
initAuth(); // also installs the sync triggers
```

Until then, auth and sync start the first time the Account page (`/auth`) or a
`useSyncStatus()` consumer is rendered.
