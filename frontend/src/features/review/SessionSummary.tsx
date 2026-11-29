import { Link } from 'react-router';
import type { Grade } from '@shizen/engine';
import type { SessionSummaryData } from './ReviewSession';

const LABEL: Record<Grade, string> = { again: 'Again', hard: 'Hard', good: 'Good', easy: 'Easy' };

export function SessionSummary({ summary, remainingDue, onAgain }: { summary: SessionSummaryData; remainingDue: number; onAgain: () => void }) {
  const total = Object.values(summary.graded).reduce((a, b) => a + b, 0);
  const minutes = Math.max(1, Math.round(summary.durationMs / 60_000));
  return (
    <div className="space-y-6 py-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">{total > 0 ? 'Session done' : 'Session ended'}</h1>
        <p className="opacity-80">
          {total > 0
            ? `You reviewed ${total} ${total === 1 ? 'item' : 'items'} in about ${minutes} min.`
            : 'Nothing was reviewed this time. That is fine.'}
        </p>
      </header>

      {total > 0 && (
        <dl className="grid grid-cols-4 gap-2 text-center">
          {(Object.keys(LABEL) as Grade[]).map((g) => (
            <div key={g} className="rounded-2xl border border-white/10 bg-white/5 py-3">
              <dt className="text-xs opacity-60">{LABEL[g]}</dt>
              <dd className="text-xl">{summary.graded[g]}</dd>
            </div>
          ))}
        </dl>
      )}

      {summary.graded.again > 0 && (
        <p className="text-sm opacity-70">The ones marked Again will come back soon in a different sentence. Missing them is part of learning.</p>
      )}
      {summary.skipped > 0 && (
        <p className="text-sm opacity-70">
          {summary.skipped} {summary.skipped === 1 ? 'item was' : 'items were'} skipped because no exercise exists for it yet.
        </p>
      )}
      <p className="text-sm opacity-70">
        {remainingDue > 0
          ? `${remainingDue} ${remainingDue === 1 ? 'review is' : 'reviews are'} still waiting. They'll keep for your next session.`
          : "You're all caught up."}
      </p>

      <div className="flex flex-wrap gap-3">
        <Link to="/" className="min-h-12 rounded-2xl bg-violet-500 px-5 py-3 font-medium text-white">
          Back home
        </Link>
        {remainingDue > 0 ? (
          <button type="button" onClick={onAgain} className="min-h-12 rounded-2xl border border-white/15 px-5 py-3">
            Another short session
          </button>
        ) : (
          <Link to="/learn" className="min-h-12 rounded-2xl border border-white/15 px-5 py-3">
            Learn something new
          </Link>
        )}
      </div>
    </div>
  );
}
