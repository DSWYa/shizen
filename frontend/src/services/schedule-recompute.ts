/**
 * Glue between sync conflicts and the SRS: when review_schedule rows conflict,
 * replay the (merged) append-only review_events and write the rebuilt rows.
 */
import { rebuildSchedule, reconcileSchedule, scheduleKey, type Skill } from '@shizen/engine';
import { db, getCurrentUserId, putRow } from './db';
import { markScheduleRecomputed, onScheduleConflict, pendingScheduleRecomputes } from './sync';

export async function recomputeSchedules(pairs: { item_id: string; skill: Skill }[]): Promise<number> {
  let written = 0;
  const byItem = new Map<string, Set<Skill>>();
  for (const p of pairs) byItem.set(p.item_id, (byItem.get(p.item_id) ?? new Set()).add(p.skill));
  const userId = getCurrentUserId();
  for (const [itemId, skills] of byItem) {
    const events = (await db.review_events.where('[user_id+item_id]').equals([userId, itemId]).toArray()).filter((e) => skills.has(e.skill));
    const existing = (await db.review_schedule.where('item_id').equals(itemId).toArray()).filter(
      (r) => r.user_id === userId && skills.has(r.skill),
    );
    const rebuilt = rebuildSchedule(events);
    for (const key of [...rebuilt.keys()]) if (!pairs.some((p) => scheduleKey(p.item_id, p.skill) === key)) rebuilt.delete(key);
    for (const row of reconcileSchedule(existing, rebuilt, () => crypto.randomUUID())) {
      await putRow('review_schedule', row);
      written++;
    }
    for (const skill of skills) await markScheduleRecomputed(itemId, skill);
  }
  return written;
}

let installed = false;
/** Register the conflict listener and finish any recomputes left from an earlier session. */
export function installScheduleRecompute(): void {
  if (installed) return;
  installed = true;
  onScheduleConflict((conflicts) => recomputeSchedules(conflicts).then(() => undefined));
  void pendingScheduleRecomputes().then((p) => (p.length ? recomputeSchedules(p) : 0));
}
