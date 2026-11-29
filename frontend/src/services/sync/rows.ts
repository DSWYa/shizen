/** Row helpers shared by sync, claim and backup: normalisation, natural keys, comparison. */
import type { SyncRow, SyncTable } from '@shizen/engine';
import { db, type TableRow } from '../db';

/** Tables whose rows can only be tombstoned after insert. They never conflict on content. */
export const APPEND_ONLY_TABLES: ReadonlySet<SyncTable> = new Set<SyncTable>(['review_events', 'handwriting_attempts']);

/**
 * Natural keys enforced as unique both in Dexie and in Postgres. Two devices can
 * create the same logical row offline under different ids; these detect that.
 */
export const NATURAL_KEYS: Partial<Record<SyncTable, readonly string[]>> = {
  user_preferences: ['user_id'],
  user_vocabulary: ['user_id', 'item_id'],
  review_schedule: ['user_id', 'item_id', 'skill'],
};

const TIMESTAMP_COLUMNS: Record<SyncTable, readonly string[]> = {
  user_preferences: [],
  user_vocabulary: ['first_seen_at'],
  review_schedule: [],
  review_events: ['reviewed_at'],
  lessons: ['started_at', 'completed_at'],
  writing_entries: [],
  handwriting_attempts: [],
  conversation_sessions: ['completed_at'],
  media: [],
  media_segments: [],
  learning_goals: [],
};
const COMMON_TIMESTAMPS = ['created_at', 'updated_at', 'deleted_at'] as const;

function toIso(value: string): string {
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? value : new Date(ms).toISOString();
}

/** Convert a Postgres row to the local shape (ISO-8601 `Z` timestamps, numeric rev). */
export function fromServer<K extends SyncTable>(table: K, raw: Record<string, unknown>): TableRow[K] {
  const row: Record<string, unknown> = { ...raw };
  for (const col of [...COMMON_TIMESTAMPS, ...TIMESTAMP_COLUMNS[table]]) {
    const v = row[col];
    if (typeof v === 'string') row[col] = toIso(v);
  }
  row.rev = Number(row.rev);
  return row as unknown as TableRow[K];
}

/** Another local row in `table` with the same natural key as `row` (different id), if any. */
export async function findByNaturalKey(table: SyncTable, row: SyncRow): Promise<SyncRow | undefined> {
  const key = NATURAL_KEYS[table];
  if (!key) return undefined;
  const t = db.table<SyncRow, string>(table);
  const values = key.map((k) => (row as unknown as Record<string, unknown>)[k]);
  if (values.some((v) => v === undefined || v === null)) return undefined;
  const matches = key.length === 1
    ? await t.where(key[0]!).equals(values[0] as string).toArray()
    : await t.where(`[${key.join('+')}]`).equals(values as string[]).toArray();
  return matches.find((r) => r.id !== row.id);
}

const META_FIELDS = new Set(['id', 'user_id', 'created_at', 'updated_at', 'rev']);

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

/** True when two rows carry the same user content (ignoring id, owner, timestamps and rev). */
export function sameContent(a: SyncRow, b: SyncRow): boolean {
  const strip = (r: SyncRow) => Object.fromEntries(
    Object.entries(r).filter(([k, v]) => !META_FIELDS.has(k) && v !== null && v !== undefined),
  );
  return stable(strip(a)) === stable(strip(b));
}
