import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { planLesson, type DailyMode, type LessonMediaSource, type LessonPlan } from '@shizen/engine';
import { content } from '@shizen/engine/content';
import { buildQueue } from '@shizen/engine/reviews/index';
import { DAILY_MODES } from '../../app/daily-modes';
import { ButtonLink, Button, Card, cx, PageHeader } from '../../components';
import { db, getCurrentUserId } from '../../services/db';
import { useReviewData } from '../review/use-review-data';
import { LessonPlayer } from './LessonPlayer';
import { usePlayableMedia } from './scene/media';
import { useScript, type Script } from '../../hooks/use-script';

const isMode = (m: string | null): m is DailyMode => m === 'low_energy' || m === 'normal' || m === 'deep_dive';

function useLearnerExtras(playableIds: ReadonlySet<string> | null) {
  const userId = getCurrentUserId();
  const playableKey = playableIds ? [...playableIds].sort().join(',') : '';
  return useLiveQuery(async () => {
    const [userVocabulary, goals, prefs, mediaRows] = await Promise.all([
      db.user_vocabulary.where('user_id').equals(userId).filter((r) => !r.deleted_at).toArray(),
      db.learning_goals.where('user_id').equals(userId).filter((g) => !g.deleted_at && g.status === 'active').toArray(),
      db.user_preferences.where('user_id').equals(userId).filter((p) => !p.deleted_at).first(),
      // Titles linked to a file on this device or on the media server can provide scenes.
      db.media.where('user_id').equals(userId).filter((m) => !m.deleted_at && !!m.local_key).toArray(),
    ]);
    goals.sort((a, b) => a.created_at.localeCompare(b.created_at));
    const media: LessonMediaSource[] = [];
    for (const m of mediaRows) {
      const segments = await db.media_segments.where('media_id').equals(m.id).filter((s) => !s.deleted_at).toArray();
      if (segments.length) media.push({ mediaId: m.id, segments, playable: playableIds?.has(m.id) ?? false });
    }
    const mediaTitles = new Map(mediaRows.map((m) => [m.id, m.part_label ? `${m.title} · ${m.part_label}` : m.title]));
    return { userVocabulary, activeGoal: goals[0] ?? null, prefs: prefs ?? null, media, mediaTitles };
  }, [userId, playableKey]);
}

function itemLabel(id: string, script: Script) {
  const v = content.vocab.get(id);
  if (v) return { ja: script.word(v).text, en: v.meanings[0] ?? '' };
  const g = content.grammar.get(id);
  return { ja: g?.pattern ?? id, en: g?.title ?? '' };
}

export function LearnPage() {
  const script = useScript();
  const [params, setParams] = useSearchParams();
  const [openedAt] = useState(() => new Date());
  const data = useReviewData(openedAt);
  const playable = usePlayableMedia();
  const extras = useLearnerExtras(playable);
  const [active, setActive] = useState<LessonPlan | null>(null);

  const requested = params.get('mode');
  const mode: DailyMode = isMode(requested) ? requested : (extras?.prefs?.daily_mode ?? 'normal');
  const fsrsParams = useMemo(() => ({ desiredRetention: data?.desiredRetention }), [data?.desiredRetention]);

  const plan = useMemo(() => {
    if (!data || !extras) return null;
    const queue = buildQueue(data.rows, openedAt, { mode, params: fsrsParams });
    return planLesson({
      content,
      mode,
      schedule: data.rows,
      userVocabulary: extras.userVocabulary,
      interests: extras.prefs?.interests ?? [],
      weights: extras.prefs?.priority_weights ?? null,
      goalMilestoneId: extras.activeGoal?.milestone_id ?? null,
      dueTasks: queue.tasks.filter((t) => t.reason !== 'new'),
      media: extras.media,
    });
  }, [data, extras, mode, openedAt, fsrsParams]);

  if (active && data) {
    return (
      <section className="mx-auto max-w-2xl">
        <h1 className="sr-only">Lesson</h1>
        <LessonPlayer plan={active} recentEvents={data.recentEvents} params={fsrsParams} onExit={() => setActive(null)} />
      </section>
    );
  }

  const milestone = plan?.milestoneId ? content.milestones.get(plan.milestoneId) : undefined;
  const reviewCount = plan?.steps.reduce((n, s) => n + (s.kind === 'review' ? s.tasks.length : 0), 0) ?? 0;

  return (
    <section className="mx-auto max-w-3xl">
      <PageHeader title="Learn" kanji="学" reading="まなぶ" description="A short lesson: hear it, understand it, recall it, then use it." />

      <fieldset className="mb-6">
        <legend className="mb-2 text-sm text-washi-400">How much energy do you have?</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {DAILY_MODES.map((m) => (
            <button
              key={m.mode}
              type="button"
              aria-pressed={mode === m.mode}
              onClick={() => setParams({ mode: m.mode }, { replace: true })}
              className={cx(
                'flex min-h-16 items-center gap-3 rounded-(--radius-card) border px-4 py-3 text-left transition-colors',
                mode === m.mode ? 'border-fuji-400 bg-fuji-950/70' : 'border-sumi-600 bg-sumi-800 hover:border-sumi-500',
              )}
            >
              <span lang="ja" aria-hidden="true" className="font-mincho text-2xl text-fuji-300">{m.kanji}</span>
              <span>
                <span className="block font-medium text-washi-50">{m.label}</span>
                <span className="block text-xs text-washi-400">about {m.minutes} min</span>
              </span>
            </button>
          ))}
        </div>
      </fieldset>

      <div className="mb-6 grid gap-2 sm:grid-cols-2">
        <ButtonLink
          to="/learn/kana"
          variant="secondary"
          className="flex h-auto w-full items-center justify-start gap-4 px-4 py-3 text-left"
        >
          <span lang="ja" aria-hidden="true" className="font-hand text-3xl text-fuji-300">ぬ</span>
          <span className="min-w-0 whitespace-normal">
            <span className="block font-medium text-washi-50">Kana handwriting</span>
            <span className="block text-sm font-normal text-washi-400">Write kana from memory and compare with the model.</span>
          </span>
        </ButtonLink>
        <ButtonLink
          to="/learn/talk"
          variant="secondary"
          className="flex h-auto w-full items-center justify-start gap-4 px-4 py-3 text-left"
        >
          <span lang="ja" aria-hidden="true" className="font-mincho text-3xl text-fuji-300">話</span>
          <span className="min-w-0 whitespace-normal">
            <span className="block font-medium text-washi-50">Conversation</span>
            <span className="block text-sm font-normal text-washi-400">Order ramen, meet someone, pay at the konbini. Type or speak.</span>
          </span>
        </ButtonLink>
      </div>

      {!plan ? (
        <p className="py-12 text-center text-washi-400">Planning your lesson…</p>
      ) : plan.steps.length === 0 ? (
        <Card className="space-y-3 text-center">
          <h2 className="text-lg font-semibold text-washi-50">You've met everything in SHIZEN's current lessons</h2>
          <p className="text-washi-300">
            Content currently covers the first six milestones (introductions, food, shopping, getting around, casual conversation, making plans). More is being written. Meanwhile, reviews and your own media keep it fresh.
          </p>
          <div className="flex justify-center gap-2">
            <ButtonLink to="/review">Go to Review</ButtonLink>
            <ButtonLink to="/media" variant="secondary">Media</ButtonLink>
          </div>
        </Card>
      ) : (
        <Card tone="accent" padding="lg" className="space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl font-semibold text-washi-50">Today's lesson</h2>
            <span className="text-washi-300">about {plan.estimatedMinutes} min</span>
          </div>
          {milestone && (
            <p className="text-sm text-washi-400">
              Toward: <span className="text-washi-200">{milestone.title}</span>
            </p>
          )}
          {plan.newItemIds.length > 0 ? (
            <div className="space-y-2">
              <p className="text-sm text-washi-400">You'll meet</p>
              <div className="flex flex-wrap gap-2">
                {plan.newItemIds.map((id) => {
                  const l = itemLabel(id, script);
                  return (
                    <span key={id} className="inline-flex max-w-full items-baseline gap-2 rounded-2xl border border-fuji-700/60 bg-fuji-950/60 px-3 py-1.5 text-sm">
                      <span lang="ja" className="text-base text-fuji-200">{l.ja}</span>
                      <span className="text-washi-300">{l.en}</span>
                    </span>
                  );
                })}
              </div>
            </div>
          ) : (
            <p className="text-washi-300">Nothing new today, just a few things worth keeping fresh.</p>
          )}
          {plan.steps[0]?.kind === 'scene' && (
            <p className="text-sm text-washi-300">
              {plan.steps[0].anchor.kind === 'clip' ? (
                <>Built around a real scene from <span className="text-washi-50">{extras?.mediaTitles.get(plan.steps[0].anchor.clip.mediaId) || 'your media'}</span>: hear it, break it down word by word, train your ear on the same words in other lines, then make your own sentences.</>
              ) : (
                <>Built around one example sentence (none of your episodes has a line with today's words yet): hear it, break it down word by word, then make your own sentences.</>
              )}
            </p>
          )}
          {reviewCount > 0 && (
            <p className="text-sm text-washi-400">
              Plus {reviewCount} {reviewCount === 1 ? 'review' : 'reviews'} of things you've learned.
            </p>
          )}
          <Button size="lg" className="w-full sm:w-auto" onClick={() => setActive(plan)}>Start lesson</Button>
        </Card>
      )}
    </section>
  );
}
