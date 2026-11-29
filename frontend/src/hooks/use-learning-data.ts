/**
 * Live, read-only views over the local database for dashboard screens.
 * Every hook returns `undefined` while loading so screens never flash a fake 0.
 */
import type { LearningGoalRow, MediaRow, SyncRow, UserVocabularyRow } from '@shizen/engine';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../services/db';
import { activityByDay, summarizeBySkill } from './stats';

const alive = <T extends SyncRow>(r: T) => !r.deleted_at;

/** Review items (any skill) whose due date has passed. Excludes new and suspended items. */
export function useDueReviewCount(nowIso: string): number | undefined {
  return useLiveQuery(
    () => db.review_schedule.where('memory.due').belowOrEqual(nowIso)
      .filter((r) => !r.deleted_at && !r.suspended && r.memory.state !== 'new').count(),
    [nowIso],
  );
}

/** Whether any review items exist at all, and when the next one is due. */
export function useReviewOverview(): { total: number; nextDue: string | null } | undefined {
  return useLiveQuery(async () => {
    const live = (r: { deleted_at: string | null; suspended: boolean }) => !r.deleted_at && !r.suspended;
    const total = await db.review_schedule.filter(live).count();
    const next = await db.review_schedule.orderBy('memory.due').filter((r) => live(r) && r.memory.state !== 'new').first();
    return { total, nextDue: next?.memory.due ?? null };
  }, []);
}

export function useActiveGoals(): LearningGoalRow[] | undefined {
  return useLiveQuery(() => db.learning_goals.where('status').equals('active').filter(alive).toArray(), []);
}

/** Vocabulary the learner has actually met, most recently touched first. */
export function useRecentVocabulary(limit = 6): UserVocabularyRow[] | undefined {
  return useLiveQuery(
    () => db.user_vocabulary.orderBy('updated_at').reverse()
      .filter((r) => !r.deleted_at && r.status !== 'unseen' && r.status !== 'ignored').limit(limit).toArray(),
    [limit],
  );
}

export function useAllVocabulary(): UserVocabularyRow[] | undefined {
  return useLiveQuery(() => db.user_vocabulary.orderBy('updated_at').reverse().filter(alive).toArray(), []);
}

export function useSkillSummary(nowIso: string) {
  return useLiveQuery(async () => summarizeBySkill(await db.review_schedule.toArray(), nowIso), [nowIso]);
}

export interface HistoryCounts {
  lessons: number;
  lessonsCompleted: number;
  reviews: number;
  writing: number;
  conversations: number;
  media: number;
  mediaDone: number;
  vocabulary: number;
}

export function useHistoryCounts(): HistoryCounts | undefined {
  return useLiveQuery(async () => {
    const [lessons, reviews, writing, conversations, media, vocabulary] = await Promise.all([
      db.lessons.filter(alive).toArray(),
      db.review_events.filter(alive).count(),
      db.writing_entries.filter(alive).count(),
      db.conversation_sessions.filter(alive).count(),
      db.media.filter(alive).toArray(),
      db.user_vocabulary.filter((r) => !r.deleted_at && r.status !== 'unseen' && r.status !== 'ignored').count(),
    ]);
    return {
      lessons: lessons.length,
      lessonsCompleted: lessons.filter((l) => l.completed_at).length,
      reviews,
      writing,
      conversations,
      media: media.length,
      mediaDone: media.filter((m) => m.status === 'done').length,
      vocabulary,
    };
  }, []);
}

/** Per-day activity (lessons started + reviews done) for the last `days` days. */
export function useActivity(days: number, now: Date) {
  const todayKey = now.toDateString();
  return useLiveQuery(async () => {
    const since = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1).toISOString();
    const [lessons, events] = await Promise.all([
      db.lessons.where('started_at').aboveOrEqual(since).filter(alive).toArray(),
      db.review_events.where('reviewed_at').aboveOrEqual(since).filter(alive).toArray(),
    ]);
    return activityByDay([...lessons.map((l) => l.started_at), ...events.map((e) => e.reviewed_at)], days, now);
  }, [days, todayKey]); // re-query when the calendar day changes, not every tick
}

/** Media the learner is watching or plans to watch, in-progress first. */
export function useCurrentMedia(): MediaRow | null | undefined {
  return useLiveQuery(async () => {
    const rows = await db.media.filter((m) => !m.deleted_at && m.status !== 'done').toArray();
    rows.sort((a, b) => (a.status === b.status ? b.updated_at.localeCompare(a.updated_at) : a.status === 'in_progress' ? -1 : 1));
    return rows[0] ?? null;
  }, []);
}

/** Number of local writes not yet pushed (the sync outbox). */
export function useOutboxCount(): number | undefined {
  return useLiveQuery(() => db.outbox.count(), []);
}
