/**
 * Conflict bookkeeping.
 *
 * - Mutable tables: the server version wins locally; the local version is saved
 *   in `db.conflicts` so nothing is lost. The learner can later keep either one.
 * - review_schedule: the row is a cache. The server row is applied, the
 *   (item, skill) is queued in `db.schedule_recompute`, and listeners registered
 *   with `onScheduleConflict` are told after the sync cycle (by then the merged
 *   review_events have been pulled), so the SRS can replay events and write
 *   the rebuilt row with `putRow`.
 */
import type { ReviewScheduleRow, Skill, SyncRow, SyncTable } from '@shizen/engine';
import { db, putRow, type ConflictEntry, type ScheduleRecomputeEntry } from '../db';

export interface ScheduleConflict {
  item_id: string;
  skill: Skill;
  /** The version now stored locally (from the server). */
  server: ReviewScheduleRow | null;
  /** The local version that was replaced. */
  local: ReviewScheduleRow | null;
}

type ScheduleConflictListener = (conflicts: ScheduleConflict[]) => void | Promise<void>;
const scheduleListeners = new Set<ScheduleConflictListener>();

/**
 * Register a callback for review_schedule conflicts. Called once per sync cycle
 * with every affected (item, skill). Returns an unsubscribe function.
 * Call `markScheduleRecomputed` after rebuilding a row. Entries also persist in
 * `pendingScheduleRecomputes()` so work missed while no listener was registered
 * (e.g. app closed mid-sync) is not lost.
 */
export function onScheduleConflict(listener: ScheduleConflictListener): () => void {
  scheduleListeners.add(listener);
  return () => { scheduleListeners.delete(listener); };
}

export async function notifyScheduleConflicts(conflicts: ScheduleConflict[]): Promise<void> {
  if (conflicts.length === 0) return;
  for (const listener of [...scheduleListeners]) {
    try {
      await listener(conflicts);
    } catch (error) {
      // A failing listener must not break sync; the queue still has the work.
      console.error('onScheduleConflict listener failed', error);
    }
  }
}

export async function queueScheduleRecompute(item_id: string, skill: Skill): Promise<void> {
  const entry: ScheduleRecomputeEntry = { item_id, skill, queuedAt: new Date().toISOString() };
  await db.schedule_recompute.put(entry);
}

export function pendingScheduleRecomputes(): Promise<ScheduleRecomputeEntry[]> {
  return db.schedule_recompute.orderBy('queuedAt').toArray();
}

export async function markScheduleRecomputed(item_id: string, skill: Skill): Promise<void> {
  await db.schedule_recompute.delete([item_id, skill]);
}

export async function recordConflict(
  table: SyncTable,
  reason: ConflictEntry['reason'],
  local: SyncRow,
  server: SyncRow | null,
  message: string | null = null,
): Promise<ConflictEntry> {
  const entry: ConflictEntry = {
    id: crypto.randomUUID(),
    table,
    rowId: local.id,
    reason,
    local,
    server,
    message,
    detectedAt: new Date().toISOString(),
    resolvedAt: null,
    resolution: null,
  };
  await db.conflicts.add(entry);
  return entry;
}

/** Conflicts the learner has not reviewed yet, newest first. */
export async function listOpenConflicts(): Promise<ConflictEntry[]> {
  const all = await db.conflicts.orderBy('detectedAt').reverse().toArray();
  return all.filter((c) => c.resolvedAt === null);
}

/**
 * Resolve a conflict.
 * - 'keep_server': accept what is stored locally now (the server version).
 * - 'keep_local': write the saved local content over the current row (as a
 *   normal edit, so it syncs with the current server rev as its base).
 */
export async function resolveConflict(id: string, choice: 'keep_server' | 'keep_local'): Promise<void> {
  const entry = await db.conflicts.get(id);
  if (!entry || entry.resolvedAt) return;
  if (choice === 'keep_local') {
    const targetId = entry.server?.id ?? entry.local.id;
    const current = await db.table<SyncRow, string>(entry.table).get(targetId);
    const content: Record<string, unknown> = { ...entry.local };
    for (const k of ['id', 'user_id', 'created_at', 'updated_at', 'rev']) delete content[k];
    await putRow(entry.table, { ...(current ?? entry.local), ...content, id: targetId } as never);
  }
  await db.conflicts.update(id, {
    resolvedAt: new Date().toISOString(),
    resolution: choice === 'keep_local' ? 'kept_local' : 'kept_server',
  });
}
