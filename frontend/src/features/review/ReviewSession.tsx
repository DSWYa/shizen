import { useCallback, useEffect, useRef, useState } from 'react';
import type { Exercise, Grade, ReviewEventRow, ReviewScheduleRow, StudyTask } from '@shizen/engine';
import { previewIntervals, scheduleKey, type FsrsParams, type IntervalPreview } from '@shizen/engine/reviews/index';
import type { ExerciseProvider } from './exercise-provider';
import { ReviewCard, type ReviewOutcome } from './ReviewCard';
import { recordReview } from './review-repo';

export interface SessionSummaryData {
  graded: Record<Grade, number>;
  /** Tasks with no exercise available yet. */
  skipped: number;
  /** Tasks not reached because the learner stopped early. */
  notReached: number;
  durationMs: number;
}

export interface ReviewSessionProps {
  tasks: StudyTask[];
  rows: ReadonlyMap<string, ReviewScheduleRow>;
  recentEvents: readonly ReviewEventRow[];
  provider: ExerciseProvider;
  params: FsrsParams;
  now: () => Date;
  onFinish: (summary: SessionSummaryData) => void;
  /** Lesson these reviews belong to (practice inside a daily lesson). */
  lessonId?: string | null;
  /** Label for the button that ends early. */
  endLabel?: string;
}

type Loaded = { exercise: Exercise; previews: Record<Grade, IntervalPreview>; shownAt: number };

export function ReviewSession({ tasks, rows, recentEvents, provider, params, now, onFinish, lessonId = null, endLabel = 'End session' }: ReviewSessionProps) {
  const [index, setIndex] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const graded = useRef<Record<Grade, number>>({ again: 0, hard: 0, good: 0, easy: 0 });
  const skipped = useRef(0);
  const startedAt = useRef(now().getTime());
  const finished = useRef(false);

  const finish = useCallback(
    (reachedIndex: number) => {
      if (finished.current) return;
      finished.current = true;
      onFinish({
        graded: { ...graded.current },
        skipped: skipped.current,
        notReached: Math.max(0, tasks.length - reachedIndex),
        durationMs: now().getTime() - startedAt.current,
      });
    },
    [onFinish, now, tasks.length],
  );

  // Build the exercise for the current task; skip tasks with no exercise yet.
  useEffect(() => {
    let cancelled = false;
    setLoaded(null);
    const task = tasks[index];
    if (!task) {
      finish(index);
      return;
    }
    const row = rows.get(scheduleKey(task.itemId, task.skill));
    const recentSentenceIds = recentEvents
      .filter((e) => e.item_id === task.itemId && e.sentence_id)
      .sort((a, b) => (a.reviewed_at < b.reviewed_at ? 1 : -1))
      .map((e) => e.sentence_id!)
      .slice(0, 5);
    Promise.resolve(provider.build(task, { recentSentenceIds, successfulRecalls: row?.successful_recalls ?? 0 }))
      .catch(() => null)
      .then((exercise) => {
        if (cancelled) return;
        if (!exercise) {
          skipped.current += 1;
          setIndex((i) => i + 1);
          return;
        }
        const t = now();
        setLoaded({ exercise, previews: previewIntervals(row?.memory ?? null, t, params), shownAt: t.getTime() });
      });
    return () => {
      cancelled = true;
    };
  }, [index, tasks, rows, recentEvents, provider, params, now, finish]);

  const onDone = useCallback(
    async (outcome: ReviewOutcome) => {
      const task = tasks[index];
      if (!task || !loaded || busy) return;
      setBusy(true);
      setError(null);
      try {
        const at = now();
        await recordReview({
          task,
          exercise: loaded.exercise,
          grade: outcome.grade,
          hinted: outcome.hinted,
          errors: outcome.errors,
          durationMs: Math.max(0, at.getTime() - loaded.shownAt),
          at,
          params,
          lessonId,
        });
        graded.current[outcome.grade] += 1;
        setIndex((i) => i + 1);
      } catch {
        setError("Couldn't save that answer on this device. Try again.");
      } finally {
        setBusy(false);
      }
    },
    [tasks, index, loaded, busy, now, params, lessonId],
  );

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between text-sm">
        <span aria-live="polite" className="opacity-70">
          {Math.min(index + 1, tasks.length)} of {tasks.length}
        </span>
        <button type="button" onClick={() => finish(index)} className="rounded-xl px-3 py-2 opacity-70 hover:opacity-100">
          {endLabel}
        </button>
      </header>
      <div className="h-1 overflow-hidden rounded-full bg-white/10">
        <div className="h-full bg-violet-400 transition-all" style={{ width: `${(index / Math.max(1, tasks.length)) * 100}%` }} />
      </div>
      {error && (
        <p role="alert" className="rounded-xl bg-rose-400/10 px-3 py-2 text-sm text-rose-200">
          {error}
        </p>
      )}
      {loaded ? (
        <ReviewCard key={`${index}:${loaded.exercise.id}`} exercise={loaded.exercise} previews={loaded.previews} check={provider.check} onDone={onDone} busy={busy} />
      ) : (
        <p className="py-12 text-center opacity-60">Preparing…</p>
      )}
    </div>
  );
}
