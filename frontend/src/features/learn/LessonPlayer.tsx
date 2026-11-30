import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { LessonPlan, LessonRow, ReviewEventRow, ReviewScheduleRow, StudyTask } from '@shizen/engine';
import { content } from '@shizen/engine/content';
import { scheduleKey, type FsrsParams } from '@shizen/engine/reviews/index';
import { Button, ButtonLink, Card, Pill, ProgressBar } from '../../components';
import { db, getCurrentUserId } from '../../services/db';
import { useExerciseProvider } from '../review/exercise-provider';
import { ReviewSession, type SessionSummaryData } from '../review/ReviewSession';
import { ensureActiveGoal, finishLesson, markVocabularyMet, saveProduction, startLesson } from './lesson-repo';
import { ClipStep } from './ClipStep';
import { segmentPlan } from './segments';
import { EncounterStep, IntroduceStep, ProduceStep } from './steps';
import { useLiveQuery } from 'dexie-react-hooks';
import { ClozeStep } from './scene/ClozeStep';
import { EarStep } from './scene/EarStep';
import { usePlayableMedia } from './scene/media';
import { RelistenStep } from './scene/RelistenStep';
import { SceneStep } from './scene/SceneStep';

async function scheduleSnapshot(): Promise<Map<string, ReviewScheduleRow>> {
  const rows = await db.review_schedule.where('user_id').equals(getCurrentUserId()).filter((r) => !r.deleted_at).toArray();
  return new Map(rows.map((r) => [scheduleKey(r.item_id, r.skill), r]));
}

function SessionSegment({
  tasks, lessonId, recentEvents, params, onDone, title, note,
}: {
  tasks: StudyTask[]; lessonId: string; recentEvents: readonly ReviewEventRow[]; params: FsrsParams;
  onDone: (s: SessionSummaryData) => void; title: string; note: string;
}) {
  const provider = useExerciseProvider();
  const [rows, setRows] = useState<Map<string, ReviewScheduleRow> | null>(null);
  const now = useCallback(() => new Date(), []);
  useEffect(() => { void scheduleSnapshot().then(setRows); }, []);
  if (!rows) return <p className="py-12 text-center text-washi-400">Preparing…</p>;
  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold text-washi-50">{title}</h2>
        <p className="text-sm text-washi-400">{note}</p>
      </div>
      <ReviewSession
        tasks={tasks}
        rows={rows}
        recentEvents={recentEvents}
        provider={provider}
        params={params}
        now={now}
        onFinish={onDone}
        lessonId={lessonId}
        endLabel="Skip the rest"
      />
    </div>
  );
}

export interface LessonPlayerProps {
  plan: LessonPlan;
  recentEvents: readonly ReviewEventRow[];
  params: FsrsParams;
  onExit: () => void;
}

export function LessonPlayer({ plan, recentEvents, params, onExit }: LessonPlayerProps) {
  const segments = useMemo(() => segmentPlan(plan.steps), [plan]);
  const [index, setIndex] = useState(0);
  const [lesson, setLesson] = useState<LessonRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reviewed = useRef<string[]>([]);
  const [graded, setGraded] = useState(0);
  const [wrote, setWrote] = useState(0);
  const started = useRef(false);
  const playable = usePlayableMedia();
  // Items met in earlier lessons (today's new ones excluded), for "met before" in breakdowns.
  const knownRows = useLiveQuery(async () => {
    const uid = getCurrentUserId();
    const [rows, met] = await Promise.all([
      db.review_schedule.where('user_id').equals(uid).filter((r) => !r.deleted_at).toArray(),
      db.user_vocabulary.where('user_id').equals(uid).filter((r) => !r.deleted_at).toArray(),
    ]);
    return [...rows.map((r) => r.item_id), ...met.map((r) => r.item_id)];
  }, []);
  const known = useMemo(() => {
    const fresh = new Set(plan.newItemIds);
    return new Set((knownRows ?? []).filter((id) => !fresh.has(id)));
  }, [knownRows, plan.newItemIds]);
  const sceneClip = plan.steps.find((s) => s.kind === 'scene' && s.anchor.kind === 'clip');

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const row = await startLesson(plan.mode, plan.newItemIds);
      if (plan.milestoneId) await ensureActiveGoal(plan.milestoneId);
      await markVocabularyMet(plan.newItemIds, 'introduced');
      setLesson(row);
    })().catch(() => setError("Couldn't start the lesson on this device. Please try again."));
  }, [plan]);

  const done = index >= segments.length;
  useEffect(() => {
    if (!done || !lesson || lesson.completed_at) return;
    void finishLesson(lesson, reviewed.current).then(setLesson);
  }, [done, lesson]);

  const next = () => setIndex((i) => i + 1);
  const afterSession = (tasks: StudyTask[], promote: boolean) => async (s: SessionSummaryData) => {
    const count = s.graded.again + s.graded.hard + s.graded.good + s.graded.easy;
    setGraded((g) => g + count);
    reviewed.current.push(...tasks.slice(0, count + s.skipped).map((t) => t.itemId));
    if (promote && count > 0) await markVocabularyMet(plan.newItemIds, 'learning');
    next();
  };

  if (error) return <Card className="text-beni-300" role="alert">{error}</Card>;
  if (!lesson) return <p className="py-12 text-center text-washi-400">Setting up your lesson…</p>;

  if (done) {
    const milestone = plan.milestoneId ? content.milestones.get(plan.milestoneId) : undefined;
    return (
      <Card tone="accent" padding="lg" className="space-y-5 text-center">
        <p lang="ja" aria-hidden="true" className="font-mincho text-5xl text-fuji-300">お疲れさま</p>
        <h2 className="text-xl font-semibold text-washi-50">Lesson done</h2>
        <div className="flex flex-wrap justify-center gap-2">
          {plan.newItemIds.map((id) => {
            const v = content.vocab.get(id);
            const g = content.grammar.get(id);
            return <Pill key={id} tone="fuji"><span lang="ja">{v?.written ?? g?.pattern ?? id}</span></Pill>;
          })}
        </div>
        <p className="text-washi-300">
          {plan.newItemIds.length > 0 && `${plan.newItemIds.length} new ${plan.newItemIds.length === 1 ? 'item' : 'items'} · `}
          {graded} {graded === 1 ? 'answer' : 'answers'} practised
          {wrote > 0 && ` · ${wrote} ${wrote === 1 ? 'sentence' : 'sentences'} written`}
        </p>
        <p className="text-sm text-washi-400">
          {plan.newItemIds.length > 0
            ? 'They are now in your review schedule and will come back in new sentences, just before you would forget them.'
            : 'Your reviews are saved.'}
          {milestone && ` You're working toward: ${milestone.title}.`}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {sceneClip?.kind === 'scene' && sceneClip.anchor.kind === 'clip' && (
            <ButtonLink to={`/media/${sceneClip.anchor.clip.mediaId}`} variant="secondary">Watch the scene in the episode</ButtonLink>
          )}
          <ButtonLink to="/">Back home</ButtonLink>
          <Button variant="secondary" onClick={onExit}>Another lesson</Button>
        </div>
      </Card>
    );
  }

  const seg = segments[index]!;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <ProgressBar value={index / segments.length} label="Lesson progress" className="flex-1" />
        <Button variant="ghost" size="sm" onClick={() => setIndex(segments.length)}>Finish early</Button>
      </div>
      {seg.kind === 'step' && seg.step.kind === 'encounter' && (
        <EncounterStep
          key={index}
          sentence={content.sentences.get(seg.step.sentenceId)!}
          newItemIds={seg.step.newItemIds}
          onDone={next}
        />
      )}
      {seg.kind === 'step' && seg.step.kind === 'scene' && (
        <SceneStep key={index} anchor={seg.step.anchor} newItemIds={seg.step.newItemIds} grammarIds={seg.step.grammarIds} known={known} playable={playable} onDone={next} />
      )}
      {seg.kind === 'step' && seg.step.kind === 'ear' && (
        <EarStep key={index} lines={seg.step.lines} sentenceIds={seg.step.sentenceIds} targetIds={seg.step.targetIds} onDone={next} />
      )}
      {seg.kind === 'step' && seg.step.kind === 'cloze' && <ClozeStep key={index} tasks={seg.step.tasks} onDone={next} />}
      {seg.kind === 'step' && seg.step.kind === 'relisten' && (
        <RelistenStep key={index} anchor={seg.step.anchor} known={known} playable={playable} onDone={next} />
      )}
      {seg.kind === 'step' && seg.step.kind === 'clip' && <ClipStep key={index} clip={seg.step.clip} onDone={next} />}
      {seg.kind === 'step' && seg.step.kind === 'introduce' && <IntroduceStep key={index} itemId={seg.step.itemId} onDone={next} />}
      {seg.kind === 'step' && seg.step.kind === 'produce' && (
        <ProduceStep
          key={index}
          itemIds={seg.step.itemIds}
          modelSentenceIds={seg.step.modelSentenceIds}
          modelLines={seg.step.modelLines}
          onSkip={next}
          onSave={async (text, prompt, self) => {
            await saveProduction({ prompt, original: text, itemIds: seg.step.kind === 'produce' ? seg.step.itemIds : [], selfAssessment: self });
            setWrote((w) => w + 1);
          }}
        />
      )}
      {seg.kind === 'practice' && (
        <SessionSegment
          key={index}
          tasks={seg.tasks}
          lessonId={lesson.id}
          recentEvents={recentEvents}
          params={params}
          onDone={afterSession(seg.tasks, true)}
          title="Practice"
          note="Recall them without looking. Mistakes are fine: they just tell SHIZEN what to bring back sooner."
        />
      )}
      {seg.kind === 'review' && (
        <SessionSegment
          key={index}
          tasks={seg.tasks}
          lessonId={lesson.id}
          recentEvents={recentEvents}
          params={params}
          onDone={afterSession(seg.tasks, false)}
          title="A few reviews"
          note="Things you learned before, in new sentences."
        />
      )}
    </div>
  );
}
