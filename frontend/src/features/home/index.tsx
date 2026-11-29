import type { DailyMode } from '@shizen/engine';
import { Link } from 'react-router';
import { DAILY_MODES, learnHref } from '../../app/daily-modes';
import { ButtonLink, Card, cx, EmptyState, Icon, LoadingText, Pill, SectionHeader, SegmentedBar, Skeleton } from '../../components';
import { bandSegments, idLabel, SKILL_LABELS, type SkillSummary } from '../../hooks/stats';
import {
  useActiveGoals, useActivity, useCurrentMedia, useDueReviewCount, useHistoryCounts, useRecentVocabulary,
  useReviewOverview, useSkillSummary,
} from '../../hooks/use-learning-data';
import { useNow } from '../../hooks/use-now';
import { usePreferences } from '../../hooks/use-preferences';
import { lookupVocabulary } from '../../hooks/vocabulary-content';
import { VocabEntry } from '../vocabulary/VocabEntry';

const linkClass = 'inline-flex min-h-9 items-center gap-1 rounded-md text-sm font-medium text-fuji-300 hover:text-fuji-200';

function TodayCard({ preferred, firstRun }: { preferred: DailyMode | undefined; firstRun: boolean | undefined }) {
  const now = useNow();
  const jaDate = now.toLocaleDateString('ja-JP', { month: 'long', day: 'numeric', weekday: 'short' });
  return (
    <Card as="section" aria-labelledby="today-title" tone="accent" padding="none" className="overflow-hidden lg:col-span-3">
      <div aria-hidden="true" className="pattern-seigaiha pattern-fade-down pointer-events-none absolute inset-y-0 right-0 w-1/2 opacity-70" />
      <span lang="ja" aria-hidden="true"
        className="writing-vertical pointer-events-none absolute top-6 right-6 hidden animate-ink-in font-mincho text-[4.5rem] leading-none font-bold text-fuji-300/25 sm:block">
        今日
      </span>
      <div className="relative p-5 sm:p-8">
        <p lang="ja" className="text-sm text-fuji-300">{jaDate}</p>
        <h1 id="today-title" className="mt-1 text-[1.75rem] leading-tight font-bold tracking-tight text-washi-50 sm:text-[2.25rem]">
          {firstRun ? 'Start your first lesson' : "Today's lesson"}
        </h1>
        <p className="mt-2 max-w-xl text-[0.9375rem] leading-relaxed text-washi-300">
          {firstRun
            ? 'Pick how much time you have. Every size teaches through real Japanese and checks what you can recall, not just recognise.'
            : 'Pick how much time you have today. Any size counts; there is nothing to catch up on.'}
        </p>

        <ul className="mt-6 grid gap-3 sm:grid-cols-3 sm:pr-24">
          {DAILY_MODES.map((m) => {
            const isPreferred = m.mode === preferred;
            return (
              <li key={m.mode}>
                <Link to={learnHref(m.mode)} aria-describedby={`mode-${m.mode}-summary`}
                  className={cx(
                    'group grid h-full grid-cols-[2.25rem_1fr] items-start gap-x-3 rounded-2xl border p-4 transition-colors sm:flex sm:flex-col',
                    isPreferred ? 'border-fuji-500/70 bg-fuji-900/50 hover:bg-fuji-900/70' : 'border-sumi-500/80 bg-sumi-850/70 hover:border-fuji-700 hover:bg-sumi-750',
                  )}>
                  <span className="row-span-2 flex items-center justify-between sm:w-full">
                    <span lang="ja" aria-hidden="true" className="font-mincho text-[1.75rem] leading-none text-fuji-200 sm:text-2xl">{m.kanji}</span>
                    <span className="hidden items-center gap-1 text-sm tabular-nums text-washi-300 sm:inline-flex">
                      <Icon name="clock" className="size-4" /> about {m.minutes} min
                    </span>
                  </span>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base font-bold text-washi-50 sm:mt-3">
                    {m.label}
                    <span className="text-sm font-normal tabular-nums text-washi-300 sm:hidden">about {m.minutes} min</span>
                    {isPreferred && <Pill tone="fuji">Your usual</Pill>}
                  </span>
                  <span id={`mode-${m.mode}-summary`} className="mt-1 text-sm leading-snug text-washi-400">{m.summary}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </Card>
  );
}

function ReviewCard() {
  const now = useNow();
  const nowIso = now.toISOString();
  const due = useDueReviewCount(nowIso);
  const overview = useReviewOverview();
  const loading = due === undefined || overview === undefined;

  return (
    <Card as="section" aria-labelledby="review-title" className="flex flex-col">
      <SectionHeader id="review-title" title="Review" kanji="復習" />
      {loading ? (
        <><LoadingText /><Skeleton className="h-10 w-24" /><Skeleton className="mt-3 h-4 w-40" /></>
      ) : overview.total === 0 ? (
        <EmptyState compact glyph="空" title="Nothing to review yet">
          Words and patterns you learn come back here when they're due, one skill at a time.
        </EmptyState>
      ) : due > 0 ? (
        <div className="flex flex-1 flex-col">
          <p className="flex items-baseline gap-2">
            <span className="text-[2.75rem] leading-none font-bold tabular-nums text-washi-50">{due}</span>
            <span className="text-washi-300">{due === 1 ? 'item is' : 'items are'} due</span>
          </p>
          <p className="mt-2 text-sm text-washi-400">Missed a day? Review what's here; nothing is lost.</p>
          <ButtonLink to="/review" className="mt-5 self-start">Start review</ButtonLink>
        </div>
      ) : (
        <EmptyState compact glyph="済" title="All caught up">
          {overview.nextDue ? `Next review ${formatWhen(overview.nextDue, now)}.` : 'Nothing is scheduled right now.'}
        </EmptyState>
      )}
    </Card>
  );
}

function formatWhen(iso: string, now: Date): string {
  const d = new Date(iso);
  const sameDay = d.toDateString() === now.toDateString();
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (sameDay) return `today at ${time}`;
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  if (d.toDateString() === tomorrow.toDateString()) return `tomorrow at ${time}`;
  return `on ${d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}`;
}

function GoalsCard() {
  const goals = useActiveGoals();
  return (
    <Card as="section" aria-labelledby="goals-title">
      <SectionHeader id="goals-title" title="Goals" kanji="目標" />
      {goals === undefined ? (
        <><LoadingText /><Skeleton className="h-4 w-48" /><Skeleton className="mt-3 h-4 w-36" /></>
      ) : goals.length === 0 ? (
        <EmptyState compact glyph="的" title="No goals yet">
          Goals are real-life things you want to do in Japanese, like ordering food or following an anime scene.
          Choosing them arrives with the curriculum.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-sumi-600/60">
          {goals.map((g) => (
            <li key={g.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
              <span className="min-w-0 truncate text-washi-100 first-letter:uppercase">{idLabel(g.milestone_id).replace(/-/g, ' ')}</span>
              {g.target_date && <span className="shrink-0 text-xs text-washi-400">by {new Date(g.target_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function ConsistencyCard() {
  const now = useNow();
  const days = useActivity(14, now);
  const active = days?.filter((d) => d.count > 0).length;
  return (
    <Card as="section" aria-labelledby="rhythm-title">
      <SectionHeader id="rhythm-title" title="Your rhythm" kanji="歩調" />
      {days === undefined ? (
        <><LoadingText /><Skeleton className="h-6 w-full" /></>
      ) : (
        <>
          <ol aria-label="Practice over the last 14 days" className="grid grid-cols-14 gap-1">
            {days.map((d) => {
              const label = d.date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
              return (
                <li key={d.key} title={label} aria-label={`${label}: ${d.count > 0 ? 'practised' : 'no practice'}`}
                  className={cx('aspect-square rounded-full', d.count > 0 ? 'bg-fuji-400' : 'border border-sumi-500 bg-sumi-700/60')} />
              );
            })}
          </ol>
          <p className="mt-3 text-sm text-washi-400">
            {active === 0
              ? 'Days you practise will fill in here. There is no streak to protect, so rest whenever you need.'
              : `You practised on ${active} of the last 14 days. Rest days are part of it.`}
          </p>
        </>
      )}
    </Card>
  );
}

function SkillsCard() {
  const now = useNow();
  const summary = useSkillSummary(now.toISOString());
  const history = useHistoryCounts();
  const tracked = summary?.filter((s) => s.total > 0);
  return (
    <Card as="section" aria-labelledby="skills-title" className="lg:col-span-2">
      <SectionHeader id="skills-title" title="What you're building" kanji="力"
        action={tracked && tracked.length > 0 ? <Link to="/progress" className={linkClass}>See progress <Icon name="chevron" className="size-4" /></Link> : undefined} />
      {summary === undefined || history === undefined ? (
        <><LoadingText /><Skeleton className="h-4 w-full" /><Skeleton className="mt-3 h-4 w-3/4" /></>
      ) : !tracked || tracked.length === 0 ? (
        <EmptyState compact glyph="始" title="Your skills will show here">
          Reading, listening, recall, writing, speaking, grammar and handwriting are each tracked on their own,
          so recognising a word never counts as being able to say it.
        </EmptyState>
      ) : (
        <>
          <ul className="flex flex-col gap-3.5">
            {tracked.map((s) => <SkillLine key={s.skill} s={s} />)}
          </ul>
          <p className="mt-4 text-sm text-washi-400">
            {history.lessonsCompleted} lesson{history.lessonsCompleted === 1 ? '' : 's'} finished, {history.reviews} review{history.reviews === 1 ? '' : 's'} done.
          </p>
        </>
      )}
    </Card>
  );
}

function SkillLine({ s }: { s: SkillSummary }) {
  const info = SKILL_LABELS[s.skill];
  return (
    <li className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-3 text-sm">
      <span className="truncate text-washi-100">{info.en}</span>
      <SegmentedBar label={`${info.en} memory strength`} segments={bandSegments(s)} />
      <span className="w-14 text-right tabular-nums text-washi-400">{s.total} item{s.total === 1 ? '' : 's'}</span>
    </li>
  );
}

function RecentVocabCard() {
  const recent = useRecentVocabulary(5);
  return (
    <Card as="section" aria-labelledby="recent-title">
      <SectionHeader id="recent-title" title="Recent words" kanji="言葉"
        action={recent && recent.length > 0 ? <Link to="/vocabulary" className={linkClass}>All words <Icon name="chevron" className="size-4" /></Link> : undefined} />
      {recent === undefined ? (
        <><LoadingText /><Skeleton className="h-4 w-40" /><Skeleton className="mt-3 h-4 w-32" /></>
      ) : recent.length === 0 ? (
        <EmptyState compact glyph="語" title="No words yet">Words you meet in lessons and media will collect here.</EmptyState>
      ) : (
        <ul className="-my-2.5 divide-y divide-sumi-600/60">
          {recent.map((r) => <li key={r.id}><VocabEntry compact row={r} item={lookupVocabulary(r.item_id)} /></li>)}
        </ul>
      )}
    </Card>
  );
}

function MediaCard() {
  const media = useCurrentMedia();
  return (
    <Card as="section" aria-labelledby="media-title" className="lg:col-span-3">
      <SectionHeader id="media-title" title="Watch, read, listen" kanji="観る" />
      {media === undefined ? (
        <><LoadingText /><Skeleton className="h-16 w-full" /></>
      ) : media === null ? (
        <EmptyState compact glyph="映" title="Add something you enjoy"
          action={<ButtonLink to="/media" variant="secondary" size="sm">Go to Media</ButtonLink>}>
          Add an anime, show, manga or podcast you already have. SHIZEN builds lessons from its subtitles or transcript.
        </EmptyState>
      ) : (
        <Link to="/media" className="flex items-center gap-4 rounded-xl p-1 hover:bg-sumi-750">
          <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl bg-sumi-700">
            {media.artwork_url ? <img src={media.artwork_url} alt="" className="size-full object-cover" /> : <Icon name="media" className="text-washi-400" />}
          </div>
          <div className="min-w-0">
            <p className="truncate font-medium text-washi-50">{media.title}{media.part_label && <span className="text-washi-400"> {media.part_label}</span>}</p>
            <p className="mt-0.5 text-sm text-washi-400">
              {media.status === 'in_progress' ? 'Continue where you left off' : 'Planned'}
              {media.stats && `. Estimated coverage ${Math.round(media.stats.estimatedCoverage * 100)}% (an estimate, not measured comprehension)`}
            </p>
          </div>
        </Link>
      )}
    </Card>
  );
}

export function Page() {
  const { prefs } = usePreferences();
  const history = useHistoryCounts();
  const firstRun = history === undefined ? undefined : history.lessons === 0 && history.reviews === 0;
  return (
    <div className="grid gap-4 sm:gap-5 lg:grid-cols-3">
      <TodayCard preferred={prefs?.daily_mode} firstRun={firstRun} />
      <ReviewCard />
      <GoalsCard />
      <ConsistencyCard />
      <SkillsCard />
      <RecentVocabCard />
      <MediaCard />
    </div>
  );
}
