import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { recomputeSchedules } from './schedule-recompute';

const ev = (id: string, grade: 'good' | 'again', at: string) => ({
  id, user_id: 'local', created_at: at, updated_at: at, rev: 1, deleted_at: null,
  item_id: 'v:taberu', skill: 'recall' as const, grade, reviewed_at: at, exercise_type: 'meaning_recall' as const,
  sentence_id: null, errors: [], duration_ms: null, lesson_id: null, hinted: false,
});

describe('recomputeSchedules', () => {
  beforeEach(async () => { await db.delete(); await db.open(); });

  it('rebuilds a review_schedule row from merged events', async () => {
    await db.review_events.bulkPut([ev('e1', 'good', '2026-11-01T00:00:00.000Z'), ev('e2', 'good', '2026-11-03T00:00:00.000Z')]);
    const written = await recomputeSchedules([{ item_id: 'v:taberu', skill: 'recall' }]);
    expect(written).toBe(1);
    const rows = await db.review_schedule.toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.memory.reps).toBe(2);
    expect(rows[0]!.successful_recalls).toBe(2);
  });
});
