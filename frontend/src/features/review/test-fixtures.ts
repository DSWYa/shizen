/** Test-only fixture exercises and seeding helpers for the review feature. */
import type { Exercise, ReviewScheduleRow, Sentence } from '@shizen/engine';
import { applyReview, newMemory } from '@shizen/engine/reviews/index';
import { db, getCurrentUserId } from '../../services/db';
import { fallbackCheck, type ExerciseProvider } from './exercise-provider';

export const NOW = new Date('2026-03-01T09:00:00.000Z');
export const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);

const sentence: Sentence = {
  id: 's:taberu-1',
  ja: 'もう昼ご飯食べた？',
  en: 'Have you eaten lunch yet?',
  tokens: [],
  provenance: 'generated',
  registers: ['casual'],
  vocabIds: ['v:taberu'],
  grammarIds: [],
};

export const FIXTURE_EXERCISES: Record<string, Exercise> = {
  'v:taberu': {
    id: 'cloze_produce:v:taberu:written_production:s:taberu-1',
    type: 'cloze_produce',
    itemId: 'v:taberu',
    skill: 'written_production',
    instruction: 'Fill the gap',
    prompt: { ja: 'もう昼ご飯＿＿た？', en: 'Have you eaten lunch yet?' },
    sentence,
    answers: ['食べ', 'たべ'],
    grading: 'auto',
    scriptStage: 'kana_kanji',
  },
  'v:mizu': {
    id: 'meaning_recall:v:mizu:recall:',
    type: 'meaning_recall',
    itemId: 'v:mizu',
    skill: 'recall',
    instruction: 'What does this mean?',
    prompt: { ja: 'みず' },
    sentence: null,
    answers: ['water'],
    grading: 'self',
    scriptStage: 'kana',
    hint: 'You drink it.',
  },
  'v:neko': {
    id: 'form_recall:v:neko:recall:',
    type: 'form_recall',
    itemId: 'v:neko',
    skill: 'recall',
    instruction: 'Say it in Japanese',
    prompt: { en: 'cat' },
    sentence: null,
    answers: ['ねこ', '猫'],
    grading: 'auto_then_self',
    scriptStage: 'kana',
  },
};

export const fixtureProvider: ExerciseProvider = {
  build: (task) => FIXTURE_EXERCISES[task.itemId] ?? null,
  check: fallbackCheck,
};

export async function resetDb() {
  await Promise.all(db.tables.map((t) => t.clear()));
}

/** Seed a schedule row reviewed once `lastReviewDaysAgo` days before NOW. */
export async function seedReviewed(itemId: string, skill: ReviewScheduleRow['skill'], lastReviewDaysAgo: number, extra: Partial<ReviewScheduleRow> = {}) {
  const memory = applyReview(null, 'good', daysAgo(lastReviewDaysAgo));
  const row: ReviewScheduleRow = {
    id: `row-${itemId}-${skill}`,
    user_id: getCurrentUserId(),
    created_at: daysAgo(lastReviewDaysAgo).toISOString(),
    updated_at: daysAgo(lastReviewDaysAgo).toISOString(),
    rev: 0,
    deleted_at: null,
    item_id: itemId,
    skill,
    memory,
    successful_recalls: 1,
    suspended: false,
    ...extra,
  };
  await db.review_schedule.put(row);
  return row;
}

export { newMemory };
