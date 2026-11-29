/**
 * Review persistence. Every write goes through `putRow` (stamps + outbox).
 * One grade = one appended review_events row + one upserted review_schedule row,
 * in a single Dexie transaction.
 */
import type { ErrorCategory, Exercise, Grade, ReviewEventRow, ReviewScheduleRow, StudyTask } from '@shizen/engine';
import { applyReview, capGradeForHint, isSuccessfulRecall, type FsrsParams } from '@shizen/engine/reviews/index';
import { db, getCurrentUserId, putRow } from '../../services/db';

export async function findScheduleRow(itemId: string, skill: StudyTask['skill']): Promise<ReviewScheduleRow | undefined> {
  const row = await db.review_schedule.where('[user_id+item_id+skill]').equals([getCurrentUserId(), itemId, skill]).first();
  return row && row.deleted_at == null ? row : undefined;
}

export interface RecordReviewInput {
  task: Pick<StudyTask, 'itemId' | 'skill'>;
  exercise: Pick<Exercise, 'type' | 'sentence'>;
  grade: Grade;
  /** The learner used a hint; caps the grade at 'hard'. */
  hinted: boolean;
  errors: ErrorCategory[];
  durationMs: number | null;
  at: Date;
  params?: FsrsParams;
  lessonId?: string | null;
}

export async function recordReview(input: RecordReviewInput): Promise<{ event: ReviewEventRow; schedule: ReviewScheduleRow }> {
  const grade = capGradeForHint(input.grade, input.hinted);
  const reviewedAt = input.at.toISOString();
  return db.transaction('rw', db.review_events, db.review_schedule, db.outbox, async () => {
    const event = await putRow('review_events', {
      id: crypto.randomUUID(),
      item_id: input.task.itemId,
      skill: input.task.skill,
      grade,
      reviewed_at: reviewedAt,
      exercise_type: input.exercise.type,
      sentence_id: input.exercise.sentence?.id ?? null,
      errors: [...new Set(input.errors)],
      duration_ms: input.durationMs,
      lesson_id: input.lessonId ?? null,
      hinted: input.hinted,
    });
    const existing = await findScheduleRow(input.task.itemId, input.task.skill);
    const memory = applyReview(existing?.memory ?? null, grade, input.at, input.params);
    const schedule = await putRow('review_schedule', {
      id: existing?.id ?? crypto.randomUUID(),
      item_id: input.task.itemId,
      skill: input.task.skill,
      memory,
      successful_recalls: (existing?.successful_recalls ?? 0) + (isSuccessfulRecall({ grade }) && !input.hinted ? 1 : 0),
      suspended: existing?.suspended ?? false,
    });
    return { event, schedule };
  });
}
