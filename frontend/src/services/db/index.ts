/**
 * Local database (IndexedDB via Dexie). Owned by workstream E.
 * Stable surface other workstreams may use:
 *   - `db.<table>` for reads (with dexie-react-hooks `useLiveQuery`)
 *   - `putRow(table, partialRow)` / `softDelete(table, id)` for ALL writes
 *     (they stamp timestamps/rev and enqueue the row for sync)
 *   - `LOCAL_USER_ID` until a user signs in
 *
 * Schema versions: never edit a published `version(n)` block. Add a new one.
 *   v1: synced tables + outbox + meta
 *   v2: `conflicts` (local versions kept after a sync conflict) and
 *       `schedule_recompute` (review_schedule rows the SRS must rebuild)
 */
import Dexie, { type EntityTable, type Table } from 'dexie';
import type {
  ConversationSessionRow, HandwritingAttemptRow, LearningGoalRow, LessonRow, MediaRow,
  MediaSegmentRow, ReviewEventRow, ReviewScheduleRow, Skill, SyncRow, SyncTable, UserPreferencesRow,
  UserVocabularyRow, WritingEntryRow,
} from '@shizen/engine';

export const LOCAL_USER_ID = 'local';

export interface OutboxEntry { seq?: number; table: SyncTable; rowId: string; baseRev: number; queuedAt: string }

/** A local row version that lost a sync conflict. Kept for the learner to review. */
export interface ConflictEntry {
  id: string;
  table: SyncTable;
  /** Id of the local row that conflicted. */
  rowId: string;
  /** rev_mismatch: edited elsewhere; duplicate: same natural key under another id; rejected: server refused it. */
  reason: 'rev_mismatch' | 'duplicate' | 'rejected';
  local: SyncRow;
  server: SyncRow | null;
  message: string | null;
  detectedAt: string;
  resolvedAt: string | null;
  resolution: 'kept_server' | 'kept_local' | null;
}

/** A review_schedule (item, skill) whose cached state must be rebuilt from review_events. */
export interface ScheduleRecomputeEntry { item_id: string; skill: Skill; queuedAt: string }

export type TableRow = {
  user_preferences: UserPreferencesRow;
  user_vocabulary: UserVocabularyRow;
  review_schedule: ReviewScheduleRow;
  review_events: ReviewEventRow;
  lessons: LessonRow;
  writing_entries: WritingEntryRow;
  handwriting_attempts: HandwritingAttemptRow;
  conversation_sessions: ConversationSessionRow;
  media: MediaRow;
  media_segments: MediaSegmentRow;
  learning_goals: LearningGoalRow;
};

export class ShizenDB extends Dexie {
  user_preferences!: EntityTable<UserPreferencesRow, 'id'>;
  user_vocabulary!: EntityTable<UserVocabularyRow, 'id'>;
  review_schedule!: EntityTable<ReviewScheduleRow, 'id'>;
  review_events!: EntityTable<ReviewEventRow, 'id'>;
  lessons!: EntityTable<LessonRow, 'id'>;
  writing_entries!: EntityTable<WritingEntryRow, 'id'>;
  handwriting_attempts!: EntityTable<HandwritingAttemptRow, 'id'>;
  conversation_sessions!: EntityTable<ConversationSessionRow, 'id'>;
  media!: EntityTable<MediaRow, 'id'>;
  media_segments!: EntityTable<MediaSegmentRow, 'id'>;
  learning_goals!: EntityTable<LearningGoalRow, 'id'>;
  outbox!: EntityTable<OutboxEntry, 'seq'>;
  meta!: EntityTable<{ key: string; value: unknown }, 'key'>;
  conflicts!: EntityTable<ConflictEntry, 'id'>;
  schedule_recompute!: Table<ScheduleRecomputeEntry, [string, Skill]>;

  constructor(name = 'shizen') {
    super(name);
    this.version(1).stores({
      user_preferences: 'id, user_id',
      user_vocabulary: 'id, user_id, &[user_id+item_id], status, updated_at',
      review_schedule: 'id, user_id, &[user_id+item_id+skill], [user_id+skill], memory.due, item_id',
      review_events: 'id, user_id, [user_id+item_id], reviewed_at, skill',
      lessons: 'id, user_id, started_at',
      writing_entries: 'id, user_id, created_at, kind',
      handwriting_attempts: 'id, user_id, kana_id, created_at',
      conversation_sessions: 'id, user_id, scenario_id, created_at',
      media: 'id, user_id, series_id, media_type, status',
      media_segments: 'id, user_id, [media_id+idx], media_id',
      learning_goals: 'id, user_id, milestone_id, status',
      outbox: '++seq, table, rowId',
      meta: 'key',
    });
    this.version(2).stores({
      conflicts: 'id, table, rowId, detectedAt',
      schedule_recompute: '[item_id+skill], queuedAt',
    });
  }
}

export const db = new ShizenDB();

let currentUserId = LOCAL_USER_ID;
export const setCurrentUserId = (id: string) => { currentUserId = id; };
export const getCurrentUserId = () => currentUserId;

type Writable<T extends SyncRow> = Omit<T, 'user_id' | 'created_at' | 'updated_at' | 'rev' | 'deleted_at'> & Partial<SyncRow>;

/** Insert or update a row locally and queue it for sync. */
export async function putRow<K extends SyncTable>(table: K, row: Writable<TableRow[K]>): Promise<TableRow[K]> {
  const t = db.table<TableRow[K], string>(table);
  const now = new Date().toISOString();
  return db.transaction('rw', t, db.outbox, async () => {
    const existing = await t.get(row.id);
    const full = {
      ...existing,
      ...row,
      user_id: existing?.user_id ?? currentUserId,
      created_at: existing?.created_at ?? now,
      updated_at: now,
      rev: existing?.rev ?? 0,
      deleted_at: row.deleted_at ?? existing?.deleted_at ?? null,
    } as TableRow[K];
    await t.put(full);
    await db.outbox.add({ table, rowId: full.id, baseRev: full.rev, queuedAt: now });
    return full;
  });
}

export async function softDelete(table: SyncTable, id: string): Promise<void> {
  const t = db.table<SyncRow, string>(table);
  const existing = await t.get(id);
  if (!existing) return;
  await putRow(table, { ...existing, deleted_at: new Date().toISOString() } as never);
}
