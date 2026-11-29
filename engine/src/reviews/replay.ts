/**
 * Rebuild `review_schedule` from the append-only `review_events` log.
 *
 * Events are the source of truth. The schedule is a cache: after a sync merge
 * (or any doubt), replay all events through FSRS and overwrite the cache.
 * Replay is deterministic: events are ordered by `reviewed_at`, ties broken by
 * event `id`, tombstoned events are ignored, and FSRS runs without fuzz.
 */
import type { Grade, ReviewEventRow, ReviewScheduleRow, Skill } from '../types';
import { applyReview, type FsrsParams, type SrsMemory } from './fsrs';

export const scheduleKey = (itemId: string, skill: Skill) => `${itemId}|${skill}`;

/**
 * Optional, forward-compatible flag. The shared contract has no `hinted`
 * column yet (requested). Until it does, the UI caps hinted answers at 'hard',
 * so a good/easy grade already implies an independent recall.
 */
type MaybeHinted = { hinted?: boolean | null };

/** Grades a learner may give after using a hint. */
export const HINTED_MAX_GRADE: Grade = 'hard';

/** Cap a grade when the learner used a hint (independent recall only counts unaided). */
export function capGradeForHint(grade: Grade, hinted: boolean): Grade {
  if (!hinted) return grade;
  return grade === 'good' || grade === 'easy' ? HINTED_MAX_GRADE : grade;
}

/**
 * `successful_recalls` rule: an event counts when it is graded good or easy
 * and the learner did not use a hint. It counts for the event's own skill
 * only (a reading success never counts toward written production).
 */
export function isSuccessfulRecall(event: Pick<ReviewEventRow, 'grade'> & MaybeHinted): boolean {
  return (event.grade === 'good' || event.grade === 'easy') && event.hinted !== true;
}

export interface RebuiltSchedule {
  item_id: string;
  skill: Skill;
  memory: SrsMemory;
  successful_recalls: number;
  /** Number of live events replayed for this pair. */
  event_count: number;
  /** Id of the last event applied (useful for diagnostics). */
  last_event_id: string;
}

/** Deterministic event order: reviewed_at, then id. */
export function compareEvents(a: ReviewEventRow, b: ReviewEventRow): number {
  const ta = Date.parse(a.reviewed_at);
  const tb = Date.parse(b.reviewed_at);
  if (ta !== tb) return ta - tb;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Replay events into schedule state per (item_id, skill).
 * Returns a Map keyed by `scheduleKey(item_id, skill)`; iteration order is
 * sorted by key so output is stable.
 */
export function rebuildSchedule(events: readonly ReviewEventRow[], params: FsrsParams = {}): Map<string, RebuiltSchedule> {
  const live = events.filter((e) => e.deleted_at == null && !Number.isNaN(Date.parse(e.reviewed_at)));
  // De-duplicate by id (the same event may arrive from local and remote copies).
  const byId = new Map<string, ReviewEventRow>();
  for (const e of live) byId.set(e.id, e);
  const ordered = [...byId.values()].sort(compareEvents);

  const acc = new Map<string, RebuiltSchedule>();
  for (const e of ordered) {
    const key = scheduleKey(e.item_id, e.skill);
    const prev = acc.get(key);
    const memory = applyReview(prev?.memory ?? null, e.grade, e.reviewed_at, params);
    acc.set(key, {
      item_id: e.item_id,
      skill: e.skill,
      memory,
      successful_recalls: (prev?.successful_recalls ?? 0) + (isSuccessfulRecall(e as ReviewEventRow & MaybeHinted) ? 1 : 0),
      event_count: (prev?.event_count ?? 0) + 1,
      last_event_id: e.id,
    });
  }
  return new Map([...acc.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

const MEMORY_KEYS = [
  'due', 'stability', 'stability_fast', 'difficulty', 'elapsed_days', 'scheduled_days',
  'reps', 'lapses', 'state', 'last_review', 'learning_step',
] as const;

/** Field-wise equality (key order may differ after a round-trip through Postgres jsonb). */
export function memoryEquals(a: SrsMemory, b: SrsMemory): boolean {
  return MEMORY_KEYS.every((k) => (a[k] ?? null) === (b[k] ?? null));
}

/** Fields of a schedule row that `putRow` needs (SyncRow fields are stamped by the db layer). */
export type ScheduleRowWrite = Pick<ReviewScheduleRow, 'id' | 'item_id' | 'skill' | 'memory' | 'successful_recalls' | 'suspended'>;

/**
 * Reconcile rebuilt state with existing cache rows.
 * - Existing rows keep their `id` and `suspended` flag; memory/recalls are replaced.
 * - Pairs with events but no row get a new row (`newId()` supplies the uuid).
 * - Rows with no events (introduced but never reviewed) are left untouched.
 * Returns only rows whose content actually changes, so callers write the minimum.
 */
export function reconcileSchedule(
  existing: readonly ReviewScheduleRow[],
  rebuilt: Map<string, RebuiltSchedule>,
  newId: () => string,
): ScheduleRowWrite[] {
  const rows = new Map<string, ReviewScheduleRow>();
  for (const r of existing) if (r.deleted_at == null) rows.set(scheduleKey(r.item_id, r.skill), r);
  const out: ScheduleRowWrite[] = [];
  for (const [key, s] of rebuilt) {
    const row = rows.get(key);
    const next: ScheduleRowWrite = {
      id: row?.id ?? newId(),
      item_id: s.item_id,
      skill: s.skill,
      memory: s.memory,
      successful_recalls: s.successful_recalls,
      suspended: row?.suspended ?? false,
    };
    if (row && memoryEquals(row.memory, next.memory) && row.successful_recalls === next.successful_recalls) continue;
    out.push(next);
  }
  return out;
}
