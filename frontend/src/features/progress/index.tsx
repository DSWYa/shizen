import { Card, EmptyState, LoadingText, PageHeader, SectionHeader, SegmentedBar, Skeleton } from '../../components';
import { bandSegments, SKILL_LABELS, STABILITY_BANDS } from '../../hooks/stats';
import { useActivity, useHistoryCounts, useSkillSummary } from '../../hooks/use-learning-data';
import { useNow } from '../../hooks/use-now';
import { ActivityChart } from './ActivityChart';

const LEGEND = [
  { label: 'Strong', className: 'bg-wakatake-500', hint: `remembered for ${STABILITY_BANDS.strong}+ days` },
  { label: 'Steady', className: 'bg-fuji-400', hint: `${STABILITY_BANDS.steady} to ${STABILITY_BANDS.strong} days` },
  { label: 'Fragile', className: 'bg-kohaku-500', hint: `under ${STABILITY_BANDS.steady} days` },
  { label: 'New', className: 'bg-sumi-500', hint: 'not reviewed yet' },
];

function SkillsSection() {
  const now = useNow();
  const summary = useSkillSummary(now.toISOString());
  const anything = summary?.some((s) => s.total > 0);
  return (
    <Card as="section" aria-labelledby="skills-title">
      <SectionHeader id="skills-title" title="Skills" kanji="技能"
        description="Each skill is tracked on its own. Strength is how long you're likely to remember an item, from your review history." />
      {summary === undefined ? (
        <><LoadingText /><Skeleton className="h-40 w-full" /></>
      ) : !anything ? (
        <EmptyState glyph="始" title="No skills tracked yet">
          After your first lesson, each word and pattern gets tracked separately for reading, listening, recall,
          writing, speaking, grammar and handwriting.
        </EmptyState>
      ) : (
        <>
          <ul className="flex flex-col divide-y divide-sumi-600/60">
            {summary.map((s) => {
              const info = SKILL_LABELS[s.skill];
              return (
                <li key={s.skill} className="grid gap-2 py-3.5 first:pt-0 sm:grid-cols-[11rem_1fr_9rem] sm:items-center sm:gap-4">
                  <div>
                    <p className="flex items-baseline gap-2 font-medium text-washi-50">
                      {info.en} <span lang="ja" className="font-mincho text-sm text-washi-500">{info.ja}</span>
                    </p>
                    <p className="text-xs text-washi-500">{info.hint}</p>
                  </div>
                  {s.total > 0
                    ? <SegmentedBar label={`${info.en} memory strength`} segments={bandSegments(s)} />
                    : <p className="text-sm text-washi-500">Not practised yet</p>}
                  <p className="text-sm tabular-nums text-washi-400 sm:text-right">
                    {s.total > 0 && <>{s.strong + s.steady} of {s.total} holding{s.due > 0 && <span className="text-kohaku-300">, {s.due} due</span>}</>}
                  </p>
                </li>
              );
            })}
          </ul>
          <ul aria-label="Legend" className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-washi-400">
            {LEGEND.map((l) => (
              <li key={l.label} className="flex items-center gap-1.5">
                <span aria-hidden="true" className={`size-2.5 rounded-full ${l.className}`} />
                <span className="text-washi-300">{l.label}</span> {l.hint}
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function ActivitySection() {
  const now = useNow();
  const days = useActivity(28, now);
  const any = days?.some((d) => d.count > 0);
  return (
    <Card as="section" aria-labelledby="activity-title">
      <SectionHeader id="activity-title" title="Last four weeks" kanji="記録" description="Lessons started and reviews done per day." />
      {days === undefined ? (
        <><LoadingText /><Skeleton className="h-32 w-full" /></>
      ) : any ? (
        <ActivityChart days={days} />
      ) : (
        <EmptyState compact glyph="日" title="No activity yet">Your practice days will appear here as a simple chart.</EmptyState>
      )}
    </Card>
  );
}

function HistorySection() {
  const h = useHistoryCounts();
  const stats = h && [
    { label: 'Lessons finished', value: h.lessonsCompleted, ja: '授業' },
    { label: 'Reviews done', value: h.reviews, ja: '復習' },
    { label: 'Words met', value: h.vocabulary, ja: '言葉' },
    { label: 'Writing entries', value: h.writing, ja: '作文' },
    { label: 'Conversations', value: h.conversations, ja: '会話' },
    { label: 'Media finished', value: h.mediaDone, ja: '作品', extra: h.media > h.mediaDone ? `${h.media - h.mediaDone} in your list` : undefined },
  ];
  return (
    <Card as="section" aria-labelledby="history-title">
      <SectionHeader id="history-title" title="History" kanji="足跡" description="Everything here is counted from what's saved on this device." />
      {stats === undefined ? (
        <><LoadingText /><Skeleton className="h-24 w-full" /></>
      ) : (
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-sumi-600/70 bg-sumi-600/70 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3">
          {stats.map((s) => (
            <div key={s.label} className="bg-sumi-800 p-4">
              <dt className="flex items-baseline justify-between gap-2 text-sm text-washi-400">
                {s.label} <span lang="ja" aria-hidden="true" className="hidden font-mincho text-xs whitespace-nowrap text-washi-500 sm:inline">{s.ja}</span>
              </dt>
              <dd className="mt-1 text-2xl font-bold tabular-nums text-washi-50">
                {s.value}
                {s.extra && <span className="ml-2 text-xs font-normal text-washi-500">{s.extra}</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  );
}

export function Page() {
  return (
    <>
      <PageHeader title="Progress" kanji="歩み" description="What you can actually do, skill by skill. No points, no streaks." />
      <div className="grid gap-4 sm:gap-5">
        <SkillsSection />
        <div className="grid gap-4 sm:gap-5 lg:grid-cols-2">
          <ActivitySection />
          <HistorySection />
        </div>
        <Card tone="quiet" as="section" aria-labelledby="later-title">
          <SectionHeader id="later-title" as="h2" title="Coming later" />
          <p className="text-sm leading-relaxed text-washi-400">
            Weak areas with recommended practice, retention trends, kana handwriting and kanji recognition breakdowns
            are not built yet. They'll appear here once the review engine produces that data.
          </p>
        </Card>
      </div>
    </>
  );
}
