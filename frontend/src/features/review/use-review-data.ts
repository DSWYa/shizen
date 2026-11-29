import { useLiveQuery } from 'dexie-react-hooks';
import type { DailyMode, ReviewEventRow, ReviewScheduleRow } from '@shizen/engine';
import { DEFAULT_DESIRED_RETENTION } from '@shizen/engine/reviews/index';
import { db, getCurrentUserId } from '../../services/db';

/** How far back weakness detection and sentence variety look. */
export const RECENT_WINDOW_DAYS = 30;

export interface ReviewData {
  rows: ReviewScheduleRow[];
  recentEvents: ReviewEventRow[];
  mode: DailyMode;
  desiredRetention: number;
}

/** Live view of everything the review page needs. `undefined` while loading. */
export function useReviewData(now: Date): ReviewData | undefined {
  const userId = getCurrentUserId();
  const since = new Date(now.getTime() - RECENT_WINDOW_DAYS * 86_400_000).toISOString();
  return useLiveQuery(async () => {
    const [rows, recentEvents, prefs] = await Promise.all([
      db.review_schedule.where('user_id').equals(userId).filter((r) => r.deleted_at == null).toArray(),
      db.review_events.where('reviewed_at').aboveOrEqual(since).filter((e) => e.user_id === userId && e.deleted_at == null).toArray(),
      db.user_preferences.where('user_id').equals(userId).filter((p) => p.deleted_at == null).first(),
    ]);
    return {
      rows,
      recentEvents,
      mode: prefs?.daily_mode ?? 'normal',
      desiredRetention: prefs?.desired_retention ?? DEFAULT_DESIRED_RETENTION,
    };
  }, [userId, since]);
}
