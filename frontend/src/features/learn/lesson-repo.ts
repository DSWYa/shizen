/**
 * Lesson persistence. All writes go through putRow (timestamps + sync outbox).
 * Graded exercises are recorded by the review repo (recordReview), so lesson
 * practice creates real review_events / review_schedule rows and the new items
 * enter spaced repetition.
 */
import type { DailyMode, LearningGoalRow, LessonRow, UserVocabularyRow, WritingEntryRow } from '@shizen/engine';
import { db, getCurrentUserId, putRow } from '../../services/db';

export async function startLesson(mode: DailyMode, newItemIds: string[], at = new Date()): Promise<LessonRow> {
  return putRow('lessons', {
    id: crypto.randomUUID(),
    mode,
    lesson_template_id: null,
    started_at: at.toISOString(),
    completed_at: null,
    summary: { newItems: newItemIds, reviewedItems: [] },
  });
}

export async function finishLesson(lesson: LessonRow, reviewedItems: string[], at = new Date()): Promise<LessonRow> {
  return putRow('lessons', {
    ...lesson,
    completed_at: at.toISOString(),
    summary: { ...lesson.summary, reviewedItems: [...new Set(reviewedItems)] },
  });
}

/** Mark vocabulary as met in a lesson ('introduced' → 'learning' once practised). */
export async function markVocabularyMet(itemIds: string[], status: UserVocabularyRow['status'], at = new Date()): Promise<void> {
  const userId = getCurrentUserId();
  for (const itemId of itemIds.filter((id) => id.startsWith('v:'))) {
    const existing = await db.user_vocabulary.where('[user_id+item_id]').equals([userId, itemId]).first();
    if (existing && !existing.deleted_at && (existing.status === 'known' || existing.status === 'ignored')) continue;
    if (existing && !existing.deleted_at && existing.status === status) continue;
    await putRow('user_vocabulary', {
      id: existing?.id ?? crypto.randomUUID(),
      item_id: itemId,
      status,
      intent_override: existing?.intent_override ?? null,
      first_seen_at: existing?.first_seen_at ?? at.toISOString(),
      media_encounters: existing?.media_encounters ?? 0,
      notes: existing?.notes ?? null,
    });
  }
}

/** Make sure there is an active goal for the milestone being studied. */
export async function ensureActiveGoal(milestoneId: string): Promise<LearningGoalRow> {
  const userId = getCurrentUserId();
  const goals = await db.learning_goals.where('user_id').equals(userId).filter((g) => !g.deleted_at).toArray();
  const same = goals.find((g) => g.milestone_id === milestoneId);
  if (same?.status === 'active') return same;
  if (same?.status === 'achieved') return same;
  return putRow('learning_goals', { id: same?.id ?? crypto.randomUUID(), milestone_id: milestoneId, status: 'active', target_date: null });
}

/** Save an original sentence the learner wrote. Self-checked: nothing is auto-marked wrong. */
export async function saveProduction(input: {
  prompt: string;
  original: string;
  itemIds: string[];
  selfAssessment: 'confident' | 'unsure';
}): Promise<WritingEntryRow> {
  return putRow('writing_entries', {
    id: crypto.randomUUID(),
    kind: 'sentence',
    prompt: input.prompt,
    original: input.original.trim(),
    corrected: null,
    corrections: [],
    item_ids: input.itemIds,
    // The learner checked it themselves against model sentences.
    corrected_by: input.selfAssessment === 'confident' ? 'self' : null,
  });
}
