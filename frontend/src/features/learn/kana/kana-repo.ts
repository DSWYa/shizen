/**
 * Kana handwriting persistence. Each self-graded attempt writes:
 *  - a handwriting_attempts row (prompt, self grade, compact strokes), and
 *  - a review (skill 'handwriting') so the kana is scheduled by FSRS,
 *    separately from recognising it.
 */
import type { Grade, HandwritingAttemptRow, ReviewScheduleRow } from '@shizen/engine';
import { newMemory } from '@shizen/engine/reviews/index';
import { db, getCurrentUserId, putRow, softDelete } from '../../../services/db';
import { findScheduleRow, recordReview } from '../../review/review-repo';

export async function handwritingRows(): Promise<ReviewScheduleRow[]> {
  const userId = getCurrentUserId();
  return db.review_schedule
    .where('[user_id+skill]')
    .equals([userId, 'handwriting'])
    .filter((r) => !r.deleted_at)
    .toArray();
}

/**
 * Mark a kana as "hard for me": it gets a handwriting row in state 'new', which
 * puts it at the front of the next session. Unmarking only removes rows that
 * were never practised, so no progress is ever deleted.
 */
export async function setKanaFlag(kanaId: string, flagged: boolean, at = new Date()): Promise<void> {
  const existing = await findScheduleRow(kanaId, 'handwriting');
  if (flagged) {
    if (existing) return;
    await putRow('review_schedule', {
      id: crypto.randomUUID(),
      item_id: kanaId,
      skill: 'handwriting',
      memory: newMemory(at),
      successful_recalls: 0,
      suspended: false,
    });
  } else if (existing && existing.memory.state === 'new' && existing.memory.reps === 0) {
    await softDelete('review_schedule', existing.id);
  }
}

export async function recordHandwriting(input: {
  kanaId: string;
  prompt: string;
  grade: Grade;
  strokes: number[][][] | null;
  durationMs: number | null;
  at?: Date;
  desiredRetention?: number;
}): Promise<HandwritingAttemptRow> {
  const at = input.at ?? new Date();
  const attempt = await putRow('handwriting_attempts', {
    id: crypto.randomUUID(),
    kana_id: input.kanaId,
    prompt: input.prompt,
    self_grade: input.grade,
    strokes: input.strokes,
  });
  await recordReview({
    task: { itemId: input.kanaId, skill: 'handwriting' },
    exercise: { type: 'kana_handwriting', sentence: null },
    grade: input.grade,
    hinted: false,
    errors: input.grade === 'again' ? ['kana_shape'] : [],
    durationMs: input.durationMs,
    at,
    params: { desiredRetention: input.desiredRetention },
  });
  return attempt;
}
