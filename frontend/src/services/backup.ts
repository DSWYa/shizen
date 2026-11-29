/**
 * Local backup: export every synced table to a JSON file, and import it back
 * (merging, never overwriting a newer row). See docs/architecture/backup.md.
 */
import { SYNC_TABLES, type SyncRow, type SyncTable } from '@shizen/engine';
import { db, getCurrentUserId, type ConflictEntry } from './db';
import { findByNaturalKey } from './sync/rows';

export const BACKUP_FORMAT = 'shizen-backup';
export const BACKUP_VERSION = 1;

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  /** Dexie schema version of the exporting app. */
  schemaVersion: number;
  exportedAt: string;
  /** Account (or 'local') that was active when exporting. Informational. */
  userId: string;
  tables: Partial<Record<SyncTable, SyncRow[]>>;
  conflicts?: ConflictEntry[];
}

export interface ImportReport {
  inserted: number;
  updated: number;
  skipped: number;
  perTable: Partial<Record<SyncTable, { inserted: number; updated: number; skipped: number }>>;
  ignoredTables: string[];
}

export class BackupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackupError';
  }
}

/** Export all synced tables (including tombstones) plus unresolved conflicts. */
export async function exportAll(): Promise<Blob> {
  const tables: Partial<Record<SyncTable, SyncRow[]>> = {};
  await db.transaction('r', [...SYNC_TABLES.map((t) => db.table(t)), db.conflicts], async () => {
    for (const table of SYNC_TABLES) tables[table] = await db.table<SyncRow, string>(table).toArray();
  });
  const file: BackupFile = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    schemaVersion: db.verno,
    exportedAt: new Date().toISOString(),
    userId: getCurrentUserId(),
    tables,
    conflicts: await db.conflicts.toArray(),
  };
  return new Blob([JSON.stringify(file)], { type: 'application/json' });
}

/** Suggested download name, e.g. shizen-backup-2026-11-29.json */
export function backupFileName(date = new Date()): string {
  return `shizen-backup-${date.toISOString().slice(0, 10)}.json`;
}

async function readText(file: Blob): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Could not read file'));
    reader.readAsText(file);
  });
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function validateRow(table: string, row: unknown, index: number): SyncRow {
  const where = `${table}[${index}]`;
  if (!isObject(row)) throw new BackupError(`${where} is not an object.`);
  if (typeof row.id !== 'string' || row.id.length === 0) throw new BackupError(`${where} has no id.`);
  if (typeof row.updated_at !== 'string' || Number.isNaN(Date.parse(row.updated_at))) {
    throw new BackupError(`${where} has an invalid updated_at.`);
  }
  if (typeof row.created_at !== 'string') throw new BackupError(`${where} has an invalid created_at.`);
  if (typeof row.rev !== 'number' || !Number.isInteger(row.rev) || row.rev < 0) throw new BackupError(`${where} has an invalid rev.`);
  if (row.deleted_at !== null && row.deleted_at !== undefined && typeof row.deleted_at !== 'string') {
    throw new BackupError(`${where} has an invalid deleted_at.`);
  }
  return { ...row, deleted_at: (row.deleted_at as string | null | undefined) ?? null } as unknown as SyncRow;
}

/** Parse and validate a backup file's text. Throws BackupError with a readable message. */
export function parseBackup(text: string): BackupFile & { ignoredTables: string[] } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError('This file is not valid JSON.');
  }
  if (!isObject(data) || data.format !== BACKUP_FORMAT) throw new BackupError('This is not a SHIZEN backup file.');
  if (typeof data.version !== 'number' || data.version > BACKUP_VERSION) {
    throw new BackupError('This backup was made by a newer version of SHIZEN. Update the app first.');
  }
  if (typeof data.schemaVersion !== 'number' || data.schemaVersion > db.verno) {
    throw new BackupError('This backup uses a newer data format than this app. Update the app first.');
  }
  if (!isObject(data.tables)) throw new BackupError('The backup has no tables.');

  const known = new Set<string>(SYNC_TABLES);
  const tables: Partial<Record<SyncTable, SyncRow[]>> = {};
  const ignoredTables: string[] = [];
  for (const [name, rows] of Object.entries(data.tables)) {
    if (!known.has(name)) { ignoredTables.push(name); continue; }
    if (!Array.isArray(rows)) throw new BackupError(`Table ${name} is not a list.`);
    tables[name as SyncTable] = rows.map((r, i) => validateRow(name, r, i));
  }
  return {
    format: BACKUP_FORMAT,
    version: data.version,
    schemaVersion: data.schemaVersion,
    exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : '',
    userId: typeof data.userId === 'string' ? data.userId : '',
    tables,
    conflicts: Array.isArray(data.conflicts) ? (data.conflicts as ConflictEntry[]) : [],
    ignoredTables,
  };
}

const isNewer = (a: SyncRow, b: SyncRow) =>
  a.updated_at > b.updated_at || (a.updated_at === b.updated_at && a.rev > b.rev);

/**
 * Import a backup. Rows are re-owned by the current user (or 'local'), merged by
 * id, and queued for sync. A row is only written when it is newer than the
 * local one (by updated_at, then rev); natural-key twins follow the same rule.
 * Everything runs in one transaction: a failure leaves the database unchanged.
 */
export async function importAll(file: Blob): Promise<ImportReport> {
  const backup = parseBackup(await readText(file));
  const owner = getCurrentUserId();
  const now = new Date().toISOString();
  const report: ImportReport = { inserted: 0, updated: 0, skipped: 0, perTable: {}, ignoredTables: backup.ignoredTables };

  await db.transaction('rw', [...SYNC_TABLES.map((t) => db.table(t)), db.outbox, db.conflicts], async () => {
    for (const table of SYNC_TABLES) {
      const rows = backup.tables[table];
      if (!rows?.length) continue;
      const t = db.table<SyncRow, string>(table);
      const counts = { inserted: 0, updated: 0, skipped: 0 };
      for (const imported of rows) {
        const row = { ...imported, user_id: owner };
        const existing = await t.get(row.id);
        if (existing && !isNewer(row, existing)) { counts.skipped++; continue; }
        const twin = await findByNaturalKey(table, row);
        if (twin) {
          if (!isNewer(row, twin)) { counts.skipped++; continue; }
          await t.delete(twin.id);
          await db.outbox.where('rowId').equals(twin.id).delete();
        }
        await t.put(row);
        await db.outbox.add({ table, rowId: row.id, baseRev: row.rev, queuedAt: now });
        if (existing) counts.updated++; else counts.inserted++;
      }
      report.perTable[table] = counts;
      report.inserted += counts.inserted;
      report.updated += counts.updated;
      report.skipped += counts.skipped;
    }
    for (const c of backup.conflicts ?? []) {
      if (isObject(c) && typeof c.id === 'string' && !(await db.conflicts.get(c.id))) await db.conflicts.add(c);
    }
  });
  return report;
}
