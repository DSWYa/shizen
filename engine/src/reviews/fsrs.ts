/**
 * Thin wrapper around ts-fsrs 6 (FSRS-7 model).
 *
 * The rest of SHIZEN only sees `MemoryState` (snake_case, ISO strings) and
 * `Grade` ('again' | 'hard' | 'good' | 'easy'). This module is the only place
 * that knows about ts-fsrs cards, ratings and Date objects.
 *
 * The scheduler is built synchronously with `defineScheduler` (same model and
 * middleware stack as ts-fsrs's async `DefaultScheduler` preset, minus fuzzing),
 * so scheduling stays a pure, deterministic function: the same events always
 * produce the same schedule. That property is what makes replay (replay.ts) safe.
 */
import {
  dateChrono,
  defineScheduler,
  Rating,
  schedulerDesiredRetentionMiddleware,
  schedulerLearningStepsMiddleware,
  schedulerMaximumIntervalMiddleware,
  schedulerMonotonicIntervalMiddleware,
  schedulerScheduledDaysMiddleware,
  schedulerStatsMiddleware,
  type StepUnit,
} from 'ts-fsrs';
import { FSRS7Model, migrateFSRS7Parameters } from 'ts-fsrs/models/fsrs-7';
import type { Grade, MemoryState } from '../types';

export const DEFAULT_DESIRED_RETENTION = 0.9;
export const DEFAULT_MAXIMUM_INTERVAL = 36_500;
const DAY_MS = 86_400_000;

export interface FsrsParams {
  /** Target probability of recall at the due date, 0.7–0.97. Default 0.9. */
  desiredRetention?: number;
  /** Cap on intervals in days. */
  maximumInterval?: number;
  learningSteps?: StepUnit[];
  relearningSteps?: StepUnit[];
  /** Optimised FSRS-7 weights (34). Omit to use the preset. */
  weights?: readonly number[];
}

/**
 * MemoryState plus the two FSRS-7 fields the shared contract does not carry
 * yet. They are stored inside the `memory` JSON object when present. When an
 * older row lacks them, we fall back to `stability` / step 0 (a lossy but
 * safe approximation; replaying events always restores the exact values).
 * Requested contract change: add these to `MemoryState`.
 */
export type SrsMemory = MemoryState & {
  stability_fast?: number;
  learning_step?: number;
};

export const GRADES: readonly Grade[] = ['again', 'hard', 'good', 'easy'];

const GRADE_TO_RATING = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
} as const;

export const gradeToRating = (grade: Grade) => GRADE_TO_RATING[grade];

export function ratingToGrade(rating: number): Grade {
  const g = GRADES[rating - 1];
  if (!g) throw new Error(`Unknown FSRS rating ${rating}`);
  return g;
}

const STATE_NAMES: readonly MemoryState['state'][] = ['new', 'learning', 'review', 'relearning'];
const STATE_TO_NUM: Record<MemoryState['state'], number> = { new: 0, learning: 1, review: 2, relearning: 3 };
const STATE_TO_STATUS = { new: 'new', learning: 'learning', relearning: 'learning', review: 'review' } as const;

function clampRetention(r: number | undefined): number {
  if (r === undefined || !Number.isFinite(r)) return DEFAULT_DESIRED_RETENTION;
  return Math.min(0.97, Math.max(0.7, r));
}

const definition = defineScheduler({ model: FSRS7Model, chrono: dateChrono }).use(
  schedulerDesiredRetentionMiddleware,
  schedulerStatsMiddleware,
  schedulerScheduledDaysMiddleware,
  schedulerLearningStepsMiddleware,
  schedulerMaximumIntervalMiddleware,
  schedulerMonotonicIntervalMiddleware,
);

function createScheduler(params: FsrsParams) {
  const relearningSteps = params.relearningSteps ?? ['10m'];
  return definition.create({
    config: {
      fractionalDays: true,
      weights: migrateFSRS7Parameters(params.weights ? Array.from(params.weights) : undefined),
      desiredRetention: clampRetention(params.desiredRetention),
      enableShortTerm: true,
      learningSteps: params.learningSteps ?? ['1m', '10m'],
      relearningSteps,
      allowModelOverride: true,
      maximumInterval: params.maximumInterval ?? DEFAULT_MAXIMUM_INTERVAL,
      clearStatsOnForget: true,
    },
  });
}

type Scheduler = ReturnType<typeof createScheduler>;
type Card = ReturnType<Scheduler['newCard']>;

const cache = new Map<string, Scheduler>();

/** Schedulers are cached per parameter set (they are immutable). */
export function getScheduler(params: FsrsParams = {}): Scheduler {
  const key = JSON.stringify([
    clampRetention(params.desiredRetention),
    params.maximumInterval ?? null,
    params.learningSteps ?? null,
    params.relearningSteps ?? null,
    params.weights ?? null,
  ]);
  let s = cache.get(key);
  if (!s) {
    s = createScheduler(params);
    cache.set(key, s);
  }
  return s;
}

const toDate = (at: Date | string) => (at instanceof Date ? at : new Date(at));

/** A never-reviewed memory state, due immediately. */
export function newMemory(at: Date | string): SrsMemory {
  const iso = toDate(at).toISOString();
  return {
    due: iso,
    stability: 0,
    stability_fast: 0,
    difficulty: 0,
    elapsed_days: 0,
    scheduled_days: 0,
    reps: 0,
    lapses: 0,
    state: 'new',
    last_review: null,
    learning_step: 0,
  };
}

function toCard(memory: SrsMemory, scheduler: Scheduler): Card {
  const base = scheduler.newCard({ now: new Date(memory.due) });
  return {
    ...base,
    stability: memory.stability,
    stabilityFast: memory.stability_fast ?? memory.stability,
    difficulty: memory.difficulty,
    state: STATE_TO_NUM[memory.state],
    scheduleStatus: STATE_TO_STATUS[memory.state],
    dueAt: new Date(memory.due),
    lastReviewAt: memory.last_review ? new Date(memory.last_review) : null,
    reps: memory.reps,
    lapses: memory.lapses,
    scheduledDays: memory.scheduled_days,
    learningStep: memory.learning_step ?? 0,
  } as Card;
}

function fromCard(card: Card, elapsedDays: number): SrsMemory {
  return {
    due: card.dueAt.toISOString(),
    stability: card.stability,
    stability_fast: card.stabilityFast,
    difficulty: card.difficulty,
    elapsed_days: elapsedDays,
    scheduled_days: card.scheduledDays,
    reps: card.reps,
    lapses: card.lapses,
    state: STATE_NAMES[card.state] ?? 'review',
    last_review: card.lastReviewAt ? card.lastReviewAt.toISOString() : null,
    learning_step: card.learningStep,
  };
}

function elapsedSince(memory: SrsMemory | null, at: Date): number {
  if (!memory?.last_review) return 0;
  return Math.max(0, (at.getTime() - new Date(memory.last_review).getTime()) / DAY_MS);
}

/**
 * Apply one review. `memory === null` means the pair has never been reviewed.
 * Pure: returns a new state, never mutates its input.
 * A review timestamped before the last review is treated as happening at the
 * last review time (clock skew between devices must not produce negative gaps).
 */
export function applyReview(
  memory: SrsMemory | null,
  grade: Grade,
  at: Date | string,
  params: FsrsParams = {},
): SrsMemory {
  const scheduler = getScheduler(params);
  let now = toDate(at);
  if (memory?.last_review && now.getTime() < new Date(memory.last_review).getTime()) {
    now = new Date(memory.last_review);
  }
  const current = memory ?? newMemory(now);
  const card = toCard(current, scheduler);
  const { card: next } = scheduler.review({ card, grade: gradeToRating(grade), now });
  return fromCard(next as Card, elapsedSince(memory, now));
}

export interface IntervalPreview {
  grade: Grade;
  due: string;
  /** Fractional days from `at` until due. */
  intervalDays: number;
  /** Short human label: "1m", "10m", "4d", "3mo", "1.2y". */
  label: string;
}

/** What each grade would schedule, for labelling grade buttons. */
export function previewIntervals(
  memory: SrsMemory | null,
  at: Date | string,
  params: FsrsParams = {},
): Record<Grade, IntervalPreview> {
  const now = toDate(at);
  const out = {} as Record<Grade, IntervalPreview>;
  for (const grade of GRADES) {
    const next = applyReview(memory, grade, now, params);
    const intervalDays = Math.max(0, (new Date(next.due).getTime() - now.getTime()) / DAY_MS);
    out[grade] = { grade, due: next.due, intervalDays, label: formatInterval(intervalDays) };
  }
  return out;
}

/**
 * Estimated probability of recall at `at` (0–1). New / never-reviewed pairs
 * return 0 (nothing to recall yet).
 */
export function retrievability(memory: SrsMemory, at: Date | string, params: FsrsParams = {}): number {
  if (memory.state === 'new' || !memory.last_review || memory.stability <= 0) return 0;
  const scheduler = getScheduler(params);
  const elapsed = elapsedSince(memory, toDate(at));
  const r = scheduler.model.forgettingCurve(
    { stability: memory.stability, stabilityFast: memory.stability_fast ?? memory.stability, difficulty: memory.difficulty },
    elapsed,
  );
  return Number.isFinite(r) ? Math.min(1, Math.max(0, r)) : 0;
}

/** Compact interval label for buttons. */
export function formatInterval(days: number): string {
  const minutes = days * 1440;
  if (minutes < 1) return '<1m';
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const hours = minutes / 60;
  if (hours < 24) return `${Math.round(hours)}h`;
  if (days < 30) return `${Math.round(days)}d`;
  if (days < 365) return `${Math.round(days / 30)}mo`;
  const years = days / 365;
  return `${years < 10 ? years.toFixed(1).replace(/\.0$/, '') : Math.round(years)}y`;
}
