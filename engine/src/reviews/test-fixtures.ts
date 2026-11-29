/** Test-only builders for review rows. Not exported from the package index. */
import type { ErrorCategory, Grade, ReviewEventRow, ReviewScheduleRow, Skill } from '../types';
import type { SrsMemory } from './fsrs';

export const T0 = '2026-01-01T00:00:00.000Z';
export const at = (days: number, base = T0) => new Date(Date.parse(base) + days * 86_400_000).toISOString();

let seq = 0;
export function event(
  itemId: string,
  skill: Skill,
  grade: Grade,
  reviewedAt: string,
  extra: Partial<ReviewEventRow> & { hinted?: boolean } = {},
): ReviewEventRow {
  seq += 1;
  return {
    id: extra.id ?? `e${String(seq).padStart(5, '0')}`,
    user_id: 'u',
    created_at: reviewedAt,
    updated_at: reviewedAt,
    rev: 1,
    deleted_at: null,
    item_id: itemId,
    skill,
    grade,
    reviewed_at: reviewedAt,
    exercise_type: 'meaning_recall',
    sentence_id: null,
    errors: [] as ErrorCategory[],
    duration_ms: null,
    lesson_id: null,
    hinted: false,
    ...extra,
  };
}

export function scheduleRow(itemId: string, skill: Skill, memory: SrsMemory, extra: Partial<ReviewScheduleRow> = {}): ReviewScheduleRow {
  return {
    id: `r:${itemId}:${skill}`,
    user_id: 'u',
    created_at: T0,
    updated_at: T0,
    rev: 1,
    deleted_at: null,
    item_id: itemId,
    skill,
    memory,
    successful_recalls: 0,
    suspended: false,
    ...extra,
  };
}
