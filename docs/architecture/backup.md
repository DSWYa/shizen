# Backups

Supabase Free keeps **no automatic backups**, and data on a device can be lost
when browser storage is cleared. SHIZEN has two independent safety nets.

## 1. In-app backup file (recommended, works offline)

Account page (`/auth`) → **Download backup**. This saves
`shizen-backup-YYYY-MM-DD.json` with:

- every row of every synced table (`SYNC_TABLES`), including tombstoned rows;
- saved conflict versions (`conflicts`);
- `schemaVersion` (the Dexie schema version), `version` (file format, now 1),
  `exportedAt` and the active `userId`.

Code: `frontend/src/services/backup.ts`

| Export | What it does |
|---|---|
| `exportAll(): Promise<Blob>` | JSON of all tables plus schema version |
| `importAll(file: Blob): Promise<ImportReport>` | validate, then merge |
| `parseBackup(text)` | validation only (throws `BackupError`) |
| `backupFileName(date?)` | suggested file name |

**Import rules**
- The whole file is validated first: format marker, file version, schema
  version (no newer than the app's), and `id` / `created_at` / `updated_at` /
  `rev` / `deleted_at` on every row. An invalid file changes nothing, because
  the import runs in a single transaction.
- Rows are merged by `id`. A row is written only when it is **newer** than the
  local one (later `updated_at`, then higher `rev`). Newer local data is never
  overwritten.
- Natural-key twins (the same vocabulary item, (item, skill) schedule, or
  preferences row under a different id) follow the same newer-wins rule.
- Imported rows are re-owned by the current account (or `local` when signed
  out) and queued for sync. Restoring into an empty Supabase project therefore
  re-uploads everything. If the server already has a newer version, the normal
  conflict rules apply: nothing is dropped silently.
- Tables the app doesn't know are skipped and listed in the report.

Back up now and then, for example monthly, or before clearing browser data or
switching devices.

## 2. Server-side export from Supabase

You need this only to back up the hosted database itself.

- **Dashboard → Table Editor:** open a table → **Export → Export as CSV**. This
  is fine for a quick look, but it is one table at a time.
- **Dashboard → Database → Backups:** on Free there are no scheduled backups to
  download.
- **Full dump (needs Docker for the CLI's `pg_dump`, or a local `pg_dump`):**
  use the connection string from Dashboard → Connect (Session pooler). Keep the
  password out of git and shell history.

  ```sh
  pg_dump "postgresql://postgres.<ref>:<password>@<pooler-host>:5432/postgres" \
    --schema=public --data-only --format=custom -f shizen-$(date +%F).dump
  ```

  Or, with Docker running: `npx supabase db dump --remote --data-only -f data.sql`
  from `backend/`.

Never commit dumps: they contain your learning data.

## Keep-alive and pausing

`.github/workflows/keepalive.yml` calls `ping()` every 3 days so the Free
project isn't paused for inactivity. See
[supabase-setup.md §5](supabase-setup.md#5-keep-alive). A paused project loses
no data and can be resumed from the Dashboard for up to a year. Meanwhile the
app keeps working locally and syncs once the project is back.
