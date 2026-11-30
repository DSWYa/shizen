import { useState } from 'react';
import type { ClozeTask } from '@shizen/engine';
import { Button, Card, cx, ProvenanceBadge } from '../../../components';
import { content } from '@shizen/engine/content';
import { useScript } from '../../../hooks/use-script';
import { LinePlayButton, sourceLabel, useMediaRows } from './media';

/**
 * "Which word fits?" in a real line. Practice only: it isn't recorded as a
 * review (the graded practice is earlier in the lesson).
 */
export function ClozeStep({ tasks, onDone }: { tasks: ClozeTask[]; onDone: () => void }) {
  const media = useMediaRows(tasks.map((t) => t.line.mediaId));
  const [i, setI] = useState(0);
  const [wrong, setWrong] = useState<string[]>([]);
  const [solved, setSolved] = useState(false);

  const task = tasks[Math.min(i, tasks.length - 1)]!;
  const reveal = solved || wrong.length >= 2;
  const answer = task.options.find((o) => o.id === task.targetId)!;
  // Kana first: the line and the choices as this learner should see them.
  const script = useScript();
  const cut = task.line.tokens.findIndex((t) => t.vocabId === task.targetId);
  const before = cut >= 0 ? script.text(task.line.tokens.slice(0, cut)) : task.before;
  const gap = cut >= 0 ? script.token(task.line.tokens[cut]!).text : task.gap;
  const after = cut >= 0 ? script.text(task.line.tokens.slice(cut + 1)) : task.after;
  const optionLabel = (id: string, fallback: string) => {
    const v = content.vocab.get(id);
    return v ? script.word(v).text : fallback;
  };
  const answerLabel = optionLabel(answer.id, answer.label);

  const choose = (id: string) => {
    if (reveal) return;
    if (id === task.targetId) setSolved(true);
    else setWrong((w) => (w.includes(id) ? w : [...w, id]));
  };

  return (
    <Card tone="raised" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-washi-50">Fill the gap</h2>
        {tasks.length > 1 && <span className="text-sm text-washi-400">{i + 1} / {tasks.length}</span>}
      </div>
      <ProvenanceBadge provenance="authentic" source={sourceLabel(media.get(task.line.mediaId), task.line.start_ms)} />
      <p className="text-washi-300">A real line from your shows. Which word goes in the gap? It may be said in a different form.</p>
      <p lang="ja" className="text-2xl leading-relaxed text-washi-50">
        {before}
        <span className={cx('mx-1 inline-block min-w-16 rounded border-b-2 px-1 text-center', reveal ? 'border-wakatake-400 text-wakatake-200' : 'border-washi-400 text-transparent')}>
          {reveal ? gap : '＿'}
        </span>
        {after}
      </p>
      <div className="flex flex-wrap gap-2">
        {task.options.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => choose(o.id)}
            disabled={reveal && o.id !== task.targetId}
            className={cx(
              'inline-flex items-baseline gap-2 rounded-2xl border px-4 py-2 text-left transition-colors',
              reveal && o.id === task.targetId ? 'border-wakatake-500 bg-wakatake-900/60'
                : wrong.includes(o.id) ? 'border-beni-500/70 bg-beni-900/40 line-through opacity-70'
                  : 'border-sumi-500 bg-sumi-700 hover:border-fuji-600',
            )}
          >
            <span lang="ja" className="text-lg text-washi-50">{optionLabel(o.id, o.label)}</span>
            {reveal && <span className="text-sm text-washi-300">{o.meaning}</span>}
          </button>
        ))}
      </div>
      {reveal && (
        <div className="space-y-3">
          <p className="text-washi-200">
            {solved && wrong.length === 0 ? 'Yes: ' : 'It’s '}
            <span lang="ja" className="text-fuji-200">{answerLabel}</span> ({answer.meaning})
            {gap !== answerLabel && <>, said here as <span lang="ja" className="text-fuji-200">{gap}</span></>}.
          </p>
          {task.line.translation && <p className="text-washi-300">{task.line.translation}</p>}
          <div className="flex flex-wrap gap-2">
            {task.line.playable && <LinePlayButton mediaId={task.line.mediaId} start_ms={task.line.start_ms} end_ms={task.line.end_ms} label="Hear the line" />}
            <Button onClick={() => { if (i + 1 >= tasks.length) { onDone(); return; } setI(i + 1); setWrong([]); setSolved(false); }}>{i + 1 < tasks.length ? 'Next' : 'Continue'}</Button>
          </div>
        </div>
      )}
    </Card>
  );
}
