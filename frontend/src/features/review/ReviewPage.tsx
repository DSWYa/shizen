import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router';
import type { DailyMode, ReviewScheduleRow, StudyTask } from '@shizen/engine';
import { buildQueue, scheduleKey, weakKeys, type FsrsParams } from '@shizen/engine/reviews/index';
import { isProviderWired, useExerciseProvider, type ExerciseProvider } from './exercise-provider';
import { ReviewSession, type SessionSummaryData } from './ReviewSession';
import { SessionSummary } from './SessionSummary';
import { useReviewData } from './use-review-data';

const MODES: { mode: DailyMode; label: string; blurb: string }[] = [
  { mode: 'low_energy', label: 'Low energy', blurb: 'about 3' },
  { mode: 'normal', label: 'Normal', blurb: 'about 10' },
  { mode: 'deep_dive', label: 'Deep dive', blurb: 'about 30' },
];

export interface ReviewPageProps {
  /** Override the exercise provider (tests, or the lead's wiring). */
  provider?: ExerciseProvider;
  /** Clock, injectable for tests. */
  now?: () => Date;
}

const systemNow = () => new Date();

export function relativeTime(target: Date, from: Date): string {
  const mins = Math.round((target.getTime() - from.getTime()) / 60_000);
  if (mins < 1) return 'in a moment';
  if (mins < 60) return `in ${mins} min`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `in ${hours} h`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'tomorrow' : `in ${days} days`;
}

type Phase = { kind: 'overview' } | { kind: 'session'; tasks: StudyTask[] } | { kind: 'summary'; summary: SessionSummaryData };

export function ReviewPage({ provider: providerProp, now = systemNow }: ReviewPageProps) {
  const contextProvider = useExerciseProvider();
  const provider = providerProp ?? contextProvider;
  const [openedAt, setOpenedAt] = useState(() => now());
  const data = useReviewData(openedAt);
  const [modeOverride, setModeOverride] = useState<DailyMode | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: 'overview' });

  const mode = modeOverride ?? data?.mode ?? 'normal';
  const params: FsrsParams = useMemo(() => ({ desiredRetention: data?.desiredRetention }), [data?.desiredRetention]);

  const queue = useMemo(() => {
    if (!data) return null;
    const weak = weakKeys(data.recentEvents, { now: openedAt });
    return buildQueue(data.rows, openedAt, { mode, weakKeys: weak, params });
  }, [data, openedAt, mode, params]);

  // Snapshot of rows at session start (the live query keeps updating as we write).
  const [sessionRows, setSessionRows] = useState<ReadonlyMap<string, ReviewScheduleRow>>(new Map());

  const start = () => {
    if (!data || !queue) return;
    setSessionRows(new Map(data.rows.map((r) => [scheduleKey(r.item_id, r.skill), r])));
    setPhase({ kind: 'session', tasks: queue.tasks });
  };

  const onFinish = useCallback(
    (summary: SessionSummaryData) => {
      // Re-anchor the clock so the remaining count reflects what is due now.
      setOpenedAt(now());
      setPhase({ kind: 'summary', summary });
    },
    [now],
  );

  if (phase.kind === 'session' && data) {
    return (
      <section className="mx-auto max-w-2xl">
        <h1 className="sr-only">Review</h1>
        <ReviewSession
          tasks={phase.tasks}
          rows={sessionRows}
          recentEvents={data.recentEvents}
          provider={provider}
          params={params}
          now={now}
          onFinish={onFinish}
        />
      </section>
    );
  }

  if (phase.kind === 'summary') {
    return (
      <section className="mx-auto max-w-2xl">
        <SessionSummary summary={phase.summary} remainingDue={queue?.dueTotal ?? 0} onAgain={() => setPhase({ kind: 'overview' })} />
      </section>
    );
  }

  if (!data || !queue) {
    return <p className="py-12 text-center opacity-60">Loading your reviews…</p>;
  }

  const wired = isProviderWired(provider);

  if (queue.tasks.length === 0) {
    return (
      <section className="mx-auto max-w-2xl space-y-4 py-8 text-center">
        <h1 className="text-2xl font-semibold">Review</h1>
        <p className="text-lg">Nothing due right now.</p>
        {queue.nextDueAt && <p className="opacity-70">Next review {relativeTime(new Date(queue.nextDueAt), openedAt)}.</p>}
        <Link to="/learn" className="inline-block rounded-2xl bg-violet-500 px-5 py-3 font-medium text-white">
          Nothing due — learn something new
        </Link>
      </section>
    );
  }

  const reviewCount = queue.dueIncluded;
  return (
    <section className="mx-auto max-w-2xl space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">Review</h1>
        <p className="text-lg">
          {reviewCount > 0 && `${reviewCount} ${reviewCount === 1 ? 'review' : 'reviews'}`}
          {reviewCount > 0 && queue.newIncluded > 0 && ' + '}
          {queue.newIncluded > 0 && `${queue.newIncluded} new`} · about {Math.max(1, queue.estimatedMinutes)} min
        </p>
        {queue.remainingDue > 0 && (
          <p className="text-sm opacity-70">
            {queue.remainingDue} more {queue.remainingDue === 1 ? 'is' : 'are'} waiting. No need to catch up all at once: they'll
            fold into your next sessions, the ones you're most likely to forget first.
          </p>
        )}
      </header>

      <fieldset className="space-y-2">
        <legend className="text-sm opacity-70">Session size</legend>
        <div className="grid grid-cols-3 gap-2">
          {MODES.map((m) => (
            <button
              key={m.mode}
              type="button"
              aria-pressed={mode === m.mode}
              onClick={() => setModeOverride(m.mode)}
              className={`min-h-14 rounded-2xl border px-2 py-2 text-sm ${mode === m.mode ? 'border-violet-400 bg-violet-400/15' : 'border-white/15 bg-white/5'}`}
            >
              <span className="block font-medium">{m.label}</span>
              <span className="block text-xs opacity-60">{m.blurb}</span>
            </button>
          ))}
        </div>
      </fieldset>

      {!wired && (
        <p role="note" className="rounded-xl border border-amber-300/30 bg-amber-300/10 px-3 py-2 text-sm">
          The exercise generator isn't connected yet, so review cards can't be shown. Your schedule is kept and nothing is lost.
        </p>
      )}

      <button
        type="button"
        onClick={start}
        disabled={!wired}
        className="min-h-14 w-full rounded-2xl bg-violet-500 px-5 py-3 text-lg font-medium text-white disabled:opacity-40"
      >
        Start
      </button>
    </section>
  );
}
