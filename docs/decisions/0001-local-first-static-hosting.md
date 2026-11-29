# ADR 0001: Local-first PWA on GitHub Pages and Supabase
Status: accepted (2026-11-29)

**Context:** The hosting must be free. GitHub Pages only serves static files.
Supabase Free pauses after about 7 days of inactivity and has no automatic
backups. The app has to keep working offline and without Claude.

**Decision:** IndexedDB (Dexie) is the store on each device. Supabase is used for
sign-in and for syncing between devices, using an outbox push and a cursor pull
with per-row `rev` checks, as described in ARCHITECTURE.md. The repo is public,
which Pages Free requires, so all user data protection comes from RLS. A GitHub
Action pings Supabase to stop it pausing, and the app can export a JSON backup
of all user data.

**Consequences:** The app keeps working while Supabase is paused or unreachable.
Sync has to handle conflicts explicitly.
