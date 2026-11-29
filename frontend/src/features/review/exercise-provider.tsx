/**
 * How the review feature gets exercises.
 *
 * The review UI depends only on the `Exercise` / `AnswerCheck` contract. The
 * builder and checker live in engine/src/exercises (workstream B).
 *
 * ── INTEGRATION POINT (lead) ────────────────────────────────────────────────
 * When engine/src/exercises lands, replace `defaultExerciseProvider` below with:
 *
 *   import { buildExercise, checkAnswer } from '@shizen/engine/exercises/index';
 *   export const defaultExerciseProvider: ExerciseProvider = {
 *     build: (task, ctx) => buildExercise(task, ctx),
 *     check: (exercise, input) => checkAnswer(exercise, input),
 *   };
 *
 * (Adjust `ctx` to whatever buildExercise expects: content, recent sentence
 * ids, script stage, ...). Nothing else in this feature needs to change.
 * ────────────────────────────────────────────────────────────────────────────
 */
import { createContext, useContext, type ReactNode } from 'react';
import type { AnswerCheck, Exercise, StudyTask } from '@shizen/engine';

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
 * Until the exercise builder is wired, no exercise can be built, and the page
 * says so honestly instead of showing a fake card.
 */
export const defaultExerciseProvider: ExerciseProvider = {
  build: () => null,
  check: fallbackCheck,
};

/** True while the default (unwired) provider is in use; the page shows a notice. */
export const isProviderWired = (p: ExerciseProvider) => p !== defaultExerciseProvider;

const Ctx = createContext<ExerciseProvider>(defaultExerciseProvider);

export function ExerciseProviderScope({ provider, children }: { provider: ExerciseProvider; children: ReactNode }) {
  return <Ctx.Provider value={provider}>{children}</Ctx.Provider>;
}

export const useExerciseProvider = () => useContext(Ctx);
