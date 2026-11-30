/**
 * How the review feature gets exercises.
 *
 * The review UI depends only on the `Exercise` / `AnswerCheck` contract. The
 * builder and checker live in engine/src/exercises (workstream B).
 *
 */
import { createContext, useContext, type ReactNode } from 'react';
import { buildExercise, checkAnswer, readingRecalls, type AnswerCheck, type Exercise, type StudyTask } from '@shizen/engine';
import { content } from '@shizen/engine/content';
import { db, getCurrentUserId } from '../../services/db';

export interface ExerciseContext {
  /** Sentence ids used recently for this item, so reviews vary sentences. */
  recentSentenceIds: string[];
  /** Successful independent recalls for this (item, skill), for script stage. */
  successfulRecalls: number;
}

export interface ExerciseProvider {
  /** Build an exercise for a task, or null when none can be built yet. */
  build(task: StudyTask, ctx: ExerciseContext): Exercise | null | Promise<Exercise | null>;
  /** Judge a typed answer. */
  check(exercise: Exercise, input: string): AnswerCheck;
}

/** NFKC, trim, collapse whitespace, drop trailing Japanese/ASCII punctuation. */
export function normalizeAnswer(s: string): string {
  return s.normalize('NFKC').trim().replace(/\s+/g, ' ').replace(/[。．.!！?？、,]+$/u, '').toLowerCase();
}

/** Minimal exact-match checker used until engine/src/exercises is wired in. */
export function fallbackCheck(exercise: Exercise, input: string): AnswerCheck {
  const given = normalizeAnswer(input);
  const matched = exercise.answers.find((a) => normalizeAnswer(a) === given);
  return matched !== undefined
    ? { correct: true, suggestedGrade: 'good', errors: [], matched: normalizeAnswer(matched) }
    : { correct: false, suggestedGrade: 'again', errors: [] };
}

/**
 * Engine-backed provider: exercises are built from bundled curriculum content
 * and checked by the rule-based checker in engine/src/exercises.
 */
export const defaultExerciseProvider: ExerciseProvider = {
  async build(task, ctx) {
    // The script stage (kana -> furigana -> kanji) follows the item's *reading* recalls.
    const reading = task.skill === 'reading'
      ? ctx.successfulRecalls
      : (await db.review_schedule.where('[user_id+item_id+skill]').equals([getCurrentUserId(), task.itemId, 'reading']).first())
          ?.successful_recalls ?? 0;
    // Kana first: the rest of the sentence uses kanji only for words the learner reads well.
    const wordRecalls = readingRecalls(await db.review_schedule.where('[user_id+skill]').equals([getCurrentUserId(), 'reading']).toArray());
    return buildExercise(task, { content, recentSentenceIds: ctx.recentSentenceIds, readingRecalls: reading, wordRecalls });
  },
  check: (exercise, input) => checkAnswer(exercise, input),
};

/** Placeholder provider kept for tests that need an unwired provider. */
export const unwiredExerciseProvider: ExerciseProvider = { build: () => null, check: fallbackCheck };

/** True while the default (unwired) provider is in use; the page shows a notice. */
export const isProviderWired = (p: ExerciseProvider) => p !== unwiredExerciseProvider;

const Ctx = createContext<ExerciseProvider>(defaultExerciseProvider);

export function ExerciseProviderScope({ provider, children }: { provider: ExerciseProvider; children: ReactNode }) {
  return <Ctx.Provider value={provider}>{children}</Ctx.Provider>;
}

export const useExerciseProvider = () => useContext(Ctx);
