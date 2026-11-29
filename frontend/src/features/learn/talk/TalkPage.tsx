import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { content } from '@shizen/engine/content';
import { ButtonLink, Card, PageHeader, Pill } from '../../../components';
import { db, getCurrentUserId } from '../../../services/db';
import { ConversationPlayer } from './ConversationPlayer';
import { conversationHistory } from './talk-repo';

const SCENARIOS = content.bundle.scenarios;

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function TalkPage() {
  const { scenarioId } = useParams();
  const navigate = useNavigate();
  const userId = getCurrentUserId();
  const data = useLiveQuery(async () => {
    const [history, goals] = await Promise.all([
      conversationHistory(),
      db.learning_goals.where('user_id').equals(userId).filter((g) => !g.deleted_at && g.status === 'active').toArray(),
    ]);
    return { history, goalMilestones: new Set(goals.map((g) => g.milestone_id)) };
  }, [userId]);

  const lastBy = useMemo(() => {
    const m = new Map<string, { at: string; ok: number; total: number }>();
    for (const s of data?.history ?? []) {
      if (!s.completed_at) continue;
      const learner = s.turns.filter((t) => t.speaker === 'learner');
      const prev = m.get(s.scenario_id);
      if (!prev || prev.at < s.completed_at) m.set(s.scenario_id, { at: s.completed_at, ok: learner.filter((t) => t.ok).length, total: learner.length });
    }
    return m;
  }, [data]);

  const scenario = scenarioId ? SCENARIOS.find((s) => s.id === `sc:${scenarioId}`) : undefined;
  if (scenario) {
    return (
      <section className="mx-auto max-w-2xl">
        <h1 className="sr-only">Conversation: {scenario.title}</h1>
        <ConversationPlayer key={scenario.id} scenario={scenario} onExit={() => navigate('/learn/talk')} />
      </section>
    );
  }

  // Scenarios for the learner's current goal first, then the rest in content order.
  const ordered = [...SCENARIOS].sort(
    (a, b) => Number(b.milestones.some((m) => data?.goalMilestones.has(m))) - Number(a.milestones.some((m) => data?.goalMilestones.has(m))),
  );

  return (
    <section className="mx-auto max-w-3xl">
      <PageHeader
        title="Conversation"
        kanji="話"
        reading="はなす"
        description="Short, realistic exchanges. Reply in your own words, typed or spoken; there's more than one right answer."
        action={<ButtonLink to="/learn" variant="ghost" size="sm">Back to Learn</ButtonLink>}
      />
      {scenarioId && <p role="alert" className="mb-4 text-kohaku-300">That conversation wasn't found. Pick one below.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {ordered.map((s) => {
          const last = lastBy.get(s.id);
          const yourTurns = s.turns.filter((t) => t.speaker === 'learner').length;
          const forGoal = s.milestones.some((m) => data?.goalMilestones.has(m));
          return (
            <Card key={s.id} as="article" className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold text-washi-50">{s.title}</h2>
                {forGoal && <Pill tone="fuji">Your goal</Pill>}
              </div>
              <p className="flex-1 text-sm text-washi-300">{s.setting}</p>
              <p className="text-xs text-washi-400">
                {yourTurns} replies · {s.milestones.map((m) => content.milestones.get(m)?.title ?? m).join(', ')}
                {last && ` · last time ${last.ok}/${last.total} on ${formatDate(last.at)}`}
              </p>
              <ButtonLink to={`/learn/talk/${s.id.slice(3)}`} variant={last ? 'secondary' : 'primary'} className="self-start">
                {last ? 'Practise again' : 'Start'}
              </ButtonLink>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
