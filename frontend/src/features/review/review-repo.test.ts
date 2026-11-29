import { beforeEach, describe, expect, it } from 'vitest';
import { rebuildSchedule, scheduleKey } from '@shizen/engine/reviews/index';
import { db } from '../../services/db';
import { findScheduleRow, recordReview } from './review-repo';
import { daysAgo, NOW, resetDb, seedReviewed } from './test-fixtures';

const exercise = { type: 'meaning_recall' as const, sentence: null };

beforeEach(resetDb);

describe('recordReview', () => {
  it('creates the schedule row when missing', async () => {
    const { event, schedule } = await recordReview({
      task: { itemId: 'v:new', skill: 'listening' }, exercise, grade: 'good', hinted: false, errors: [], durationMs: 1200, at: NOW,
    });
    expect(event.user_id).toBe('local');
    expect(schedule.memory.reps).toBe(1);
    expect(schedule.successful_recalls).toBe(1);
    expect(await findScheduleRow('v:new', 'listening')).toMatchObject({ id: schedule.id });
  });

  it('updates an existing row in place, caps hinted grades, de-duplicates errors', async () => {
    const seeded = await seedReviewed('v:a', 'recall', 20, { suspended: false });
    const { event, schedule } = await recordReview({
      task: { itemId: 'v:a', skill: 'recall' }, exercise, grade: 'easy', hinted: true, errors: ['particle', 'particle'], durationMs: null, at: NOW,
    });
    expect(event.grade).toBe('hard');
    expect(event.errors).toEqual(['particle']);
    expect(schedule.id).toBe(seeded.id);
    expect(schedule.successful_recalls).toBe(1);
    expect(await db.review_schedule.count()).toBe(1);
  });

  it('keeps the cache consistent with an event replay', async () => {
    const grades = ['good', 'again', 'good', 'hard'] as const;
    for (let i = 0; i < grades.length; i++) {
      await recordReview({ task: { itemId: 'v:r', skill: 'reading' }, exercise, grade: grades[i]!, hinted: false, errors: [], durationMs: null, at: daysAgo(30 - i * 7) });
    }
    const rebuilt = rebuildSchedule(await db.review_events.toArray()).get(scheduleKey('v:r', 'reading'))!;
    const row = (await findScheduleRow('v:r', 'reading'))!;
    expect(row.memory).toEqual(rebuilt.memory);
    expect(row.successful_recalls).toBe(rebuilt.successful_recalls);
  });
});
