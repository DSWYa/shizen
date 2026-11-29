import type { MemoryState, ReviewScheduleRow, Skill, UserVocabularyRow } from '../types';

let n = 0;
const T0 = '2026-11-01T00:00:00.000Z';

/** Build a review_schedule row for tests. */
export function row(itemId: string, skill: Skill, memory: Partial<MemoryState> = {}, extra: Partial<ReviewScheduleRow> = {}): ReviewScheduleRow {
  n++;
  return {
    id: `row-${n}`,
    user_id: 'u',
    created_at: T0,
    updated_at: T0,
    rev: 1,
    deleted_at: null,
    item_id: itemId,
    skill,
    memory: {
      due: '2026-12-01T00:00:00.000Z',
      stability: 10,
      difficulty: 5,
      elapsed_days: 0,
      scheduled_days: 10,
      reps: 3,
      lapses: 0,
      state: 'review',
      last_review: T0,
      ...memory,
    },
    successful_recalls: 0,
    suspended: false,
    ...extra,
  };
}

export function userVocab(itemId: string, status: UserVocabularyRow['status'], media_encounters = 0): UserVocabularyRow {
  n++;
  return {
    id: `uv-${n}`, user_id: 'u', created_at: T0, updated_at: T0, rev: 1, deleted_at: null,
    item_id: itemId, status, intent_override: null, first_seen_at: null, media_encounters, notes: null,
  };
}
