import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { isSingleKana, kanaAnchorWord, kanaPracticeQueue, encodeStrokes, type Grade, type KanaInfo, type KanaScript, type KanaTask, type ReviewScheduleRow } from '@shizen/engine';
import { content } from '@shizen/engine/content';
import { Button, ButtonLink, Card, cx, HandwritingCanvas, PageHeader, ProgressBar, type Stroke } from '../../../components';
import { db, getCurrentUserId } from '../../../services/db';
import { handwritingRows, recordHandwriting, setKanaFlag } from './kana-repo';

const KANA = content.bundle.kana;
const byId = new Map(KANA.map((k) => [k.id, k]));
const byChar = new Map(KANA.map((k) => [k.char, k]));

type Status = 'unstarted' | 'flagged' | 'learning' | 'solid' | 'weak';

function statusOf(row: ReviewScheduleRow | undefined): Status {
  if (!row) return 'unstarted';
  const m = row.memory;
  if (m.state === 'new') return 'flagged';
  if (m.lapses > 0 && m.stability < 7) return 'weak';
  return m.stability >= 7 ? 'solid' : 'learning';
}

const STATUS_STYLE: Record<Status, string> = {
  unstarted: 'border-sumi-600 bg-sumi-800 text-washi-400',
  flagged: 'border-fuji-400 bg-fuji-950 text-fuji-200',
  learning: 'border-sora-500/60 bg-sumi-750 text-washi-100',
  weak: 'border-kohaku-300/70 bg-sumi-750 text-kohaku-300',
  solid: 'border-wakatake-500/70 bg-wakatake-900/50 text-wakatake-300',
};
const STATUS_LABEL: Record<Status, string> = {
  unstarted: 'Not practised',
  flagged: 'Marked hard',
  learning: 'Learning',
  weak: 'Slipping',
  solid: 'Solid (a week+)',
};

/** Blank out the target kana in its anchor word: "い＿ (dog)". */
function anchorCue(k: KanaInfo): { cue: string; meaning: string } | null {
  const w = kanaAnchorWord(content, k.char);
  if (!w) return null;
  return { cue: w.reading.split(k.char).join('＿'), meaning: w.meanings[0] ?? '' };
}

const GRADES: { grade: Grade; label: string; hint: string }[] = [
  { grade: 'again', label: "Didn't know", hint: 'Wrong or blank' },
  { grade: 'hard', label: 'Shaky', hint: 'Right, but unsure or off-shape' },
  { grade: 'good', label: 'Got it', hint: 'Right shape from memory' },
  { grade: 'easy', label: 'Easy', hint: 'Instant and confident' },
];

function Practice({ tasks, desiredRetention, onDone }: { tasks: KanaTask[]; desiredRetention: number; onDone: (r: { graded: Record<Grade, number>; missed: string[] }) => void }) {
  const [index, setIndex] = useState(0);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shownAt = useRef(0);
  useEffect(() => { shownAt.current = Date.now(); }, []);
  const pad = useRef({ width: 0, height: 0 });
  const graded = useRef<Record<Grade, number>>({ again: 0, hard: 0, good: 0, easy: 0 });
  const missed = useRef<string[]>([]);
  const onSize = useCallback((s: { width: number; height: number }) => { pad.current = s; }, []);

  const task = tasks[index]!;
  const k = byId.get(task.kanaId)!;
  const cue = useMemo(() => anchorCue(k), [k]);
  const confusables = (k.confusables ?? []).map((c) => byChar.get(c)).filter((x): x is KanaInfo => !!x);

  const grade = async (g: Grade) => {
    setBusy(true);
    setError(null);
    try {
      await recordHandwriting({
        kanaId: k.id,
        prompt: k.romaji,
        grade: g,
        strokes: strokes.length ? encodeStrokes(strokes, pad.current.width, pad.current.height) : null,
        durationMs: Date.now() - shownAt.current,
        desiredRetention,
      });
      graded.current[g] += 1;
      if (g === 'again') missed.current.push(k.char);
      if (index + 1 >= tasks.length) onDone({ graded: graded.current, missed: missed.current });
      else {
        setIndex(index + 1);
        setStrokes([]);
        setRevealed(false);
        shownAt.current = Date.now();
      }
    } catch {
      setError("Couldn't save that on this device. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <ProgressBar value={index / tasks.length} label="Practice progress" className="flex-1" />
        <span className="text-sm text-washi-400" aria-live="polite">{index + 1} / {tasks.length}</span>
        <Button variant="ghost" size="sm" onClick={() => onDone({ graded: graded.current, missed: missed.current })}>Stop</Button>
      </div>
      <Card tone="raised" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm text-washi-400">Write the {k.script} for</p>
            <p className="font-mono text-5xl tracking-wide text-washi-50">{k.romaji}</p>
          </div>
          {cue && (
            <p className="text-right text-sm text-washi-400">
              as in <span lang="ja" className="text-lg text-washi-200">{cue.cue}</span>
              <span className="block">{cue.meaning}</span>
            </p>
          )}
        </div>
        {task.reason === 'contrast' && !revealed && (
          <p className="text-sm text-fuji-200">This one is easy to mix up with one you just wrote. Take your time.</p>
        )}

        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <HandwritingCanvas
            strokes={strokes}
            onChange={setStrokes}
            ghost={revealed ? k.char : null}
            disabled={revealed}
            onSize={onSize}
            label={`Writing pad for ${k.romaji}. ${strokes.length} ${strokes.length === 1 ? 'stroke' : 'strokes'} drawn.`}
          />
          {revealed && (
            <div className="flex flex-col items-center gap-2 sm:items-start">
              <p className="text-sm text-washi-400">Model</p>
              <p lang="ja" className="font-hand text-8xl leading-none text-washi-50">{k.char}</p>
              {confusables.length > 0 && (
                <p className="max-w-56 text-sm text-washi-300">
                  Don't confuse with{' '}
                  {confusables.map((c) => <span key={c.id} lang="ja" className="mx-0.5 font-hand text-2xl text-kohaku-300">{c.char}</span>)}
                </p>
              )}
            </div>
          )}
        </div>

        {!revealed ? (
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setRevealed(true)} disabled={strokes.length === 0}>Compare</Button>
            <Button variant="secondary" onClick={() => setStrokes(strokes.slice(0, -1))} disabled={strokes.length === 0}>Undo stroke</Button>
            <Button variant="ghost" onClick={() => setStrokes([])} disabled={strokes.length === 0}>Clear</Button>
            <Button variant="ghost" onClick={() => setRevealed(true)}>I don't remember</Button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-washi-400">
              The model is shown faintly over your writing. How did it go? You decide: SHIZEN doesn't auto-score
              handwriting, because simple shape matching isn't reliable enough to trust. Stroke order isn't checked yet.
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {GRADES.map((g) => (
                <button
                  key={g.grade}
                  type="button"
                  disabled={busy || (strokes.length === 0 && g.grade !== 'again')}
                  onClick={() => void grade(g.grade)}
                  className={cx(
                    'min-h-14 rounded-(--radius-control) border px-3 py-2 text-left transition-colors disabled:opacity-40',
                    g.grade === 'again' ? 'border-beni-500/40 bg-beni-900/40' : 'border-sumi-500 bg-sumi-700 hover:border-fuji-700',
                  )}
                >
                  <span className="block font-medium text-washi-50">{g.label}</span>
                  <span className="block text-xs text-washi-400">{g.hint}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-beni-300">{error}</p>}
      </Card>
    </div>
  );
}

export function KanaPage() {
  const userId = getCurrentUserId();
  const [script, setScript] = useState<Exclude<KanaScript, 'both'>>('hiragana');
  const [marking, setMarking] = useState(false);
  const [session, setSession] = useState<KanaTask[] | null>(null);
  const [result, setResult] = useState<{ graded: Record<Grade, number>; missed: string[] } | null>(null);
  const [openedAt, setOpenedAt] = useState(() => new Date());

  const data = useLiveQuery(async () => {
    const [rows, prefs] = await Promise.all([
      handwritingRows(),
      db.user_preferences.where('user_id').equals(userId).filter((p) => !p.deleted_at).first(),
    ]);
    return { rows, desiredRetention: prefs?.desired_retention ?? 0.9 };
  }, [userId]);

  const rowByKana = useMemo(() => new Map((data?.rows ?? []).map((r) => [r.item_id, r])), [data]);
  const queue = useMemo(
    () => (data ? kanaPracticeQueue({ kana: KANA, rows: data.rows, now: openedAt, script }) : []),
    [data, openedAt, script],
  );
  const chart = KANA.filter((k) => k.script === script && isSingleKana(k));

  if (session && data) {
    return (
      <section className="mx-auto max-w-2xl">
        <h1 className="sr-only">Kana handwriting practice</h1>
        <Practice
          tasks={session}
          desiredRetention={data.desiredRetention}
          onDone={(r) => { setSession(null); setResult(r); setOpenedAt(new Date()); }}
        />
      </section>
    );
  }

  const counts = queue.reduce<Record<string, number>>((acc, t) => ({ ...acc, [t.reason]: (acc[t.reason] ?? 0) + 1 }), {});
  return (
    <section className="mx-auto max-w-3xl">
      <PageHeader
        title="Kana handwriting"
        kanji="書"
        reading="かく"
        description="Write each kana from memory, then compare with the model. Writing is tracked separately from reading."
        action={<ButtonLink to="/learn" variant="ghost" size="sm">Back to Learn</ButtonLink>}
      />

      {result && (
        <Card tone="accent" className="mb-6 space-y-2">
          <h2 className="text-lg font-semibold text-washi-50">Practice saved</h2>
          <p className="text-washi-300">
            {result.graded.good + result.graded.easy} from memory · {result.graded.hard} shaky · {result.graded.again} to revisit
          </p>
          {result.missed.length > 0 && (
            <p className="text-sm text-washi-400">
              Coming back soon: <span lang="ja" className="font-hand text-xl text-kohaku-300">{result.missed.join(' ')}</span>
            </p>
          )}
        </Card>
      )}

      <div role="group" aria-label="Script" className="mb-4 inline-flex rounded-(--radius-control) border border-sumi-600 bg-sumi-800 p-1">
        {(['hiragana', 'katakana'] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={script === s}
            onClick={() => setScript(s)}
            className={cx('rounded-md px-4 py-2 text-sm', script === s ? 'bg-fuji-900 text-fuji-100' : 'text-washi-400 hover:text-washi-100')}
          >
            <span lang="ja">{s === 'hiragana' ? 'ひらがな' : 'カタカナ'}</span>
          </button>
        ))}
      </div>

      <Card tone="raised" className="mb-6 space-y-3">
        {!data ? (
          <p className="text-washi-400">Loading…</p>
        ) : queue.length === 0 ? (
          <p className="text-washi-300">Nothing to practise in {script} right now. Everything you've written is scheduled for later.</p>
        ) : (
          <>
            <p className="text-washi-200">
              {queue.length} to write · about {Math.max(1, Math.round(queue.length * 0.4))} min
            </p>
            <p className="text-sm text-washi-400">
              {[
                counts.due && `${counts.due} due`,
                counts.flagged && `${counts.flagged} you marked hard`,
                counts.weak && `${counts.weak} slipping`,
                counts.contrast && `${counts.contrast} look-alike`,
                counts.new && `${counts.new} new`,
              ].filter(Boolean).join(' · ')}
            </p>
            <Button size="lg" onClick={() => { setResult(null); setSession(queue); }}>Start writing</Button>
          </>
        )}
      </Card>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-washi-50">Your chart</h2>
        <Button variant={marking ? 'primary' : 'secondary'} size="sm" aria-pressed={marking} onClick={() => setMarking(!marking)}>
          {marking ? 'Done marking' : 'Mark ones you find hard'}
        </Button>
      </div>
      {marking && (
        <p className="mb-3 text-sm text-fuji-200">
          Tap the kana you can read but struggle to write. They'll come first in your next session.
        </p>
      )}
      <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
        {chart.map((k) => {
          const st = statusOf(rowByKana.get(k.id));
          const canToggle = st === 'unstarted' || st === 'flagged';
          return (
            <button
              key={k.id}
              type="button"
              disabled={!marking || !canToggle}
              aria-pressed={marking ? st === 'flagged' : undefined}
              title={`${k.romaji}: ${STATUS_LABEL[st]}`}
              aria-label={`${k.char} ${k.romaji}, ${STATUS_LABEL[st]}`}
              onClick={() => void setKanaFlag(k.id, st !== 'flagged')}
              className={cx(
                'flex aspect-square flex-col items-center justify-center rounded-(--radius-control) border transition-colors',
                STATUS_STYLE[st],
                marking && canToggle && 'cursor-pointer hover:border-fuji-300',
                !marking && 'cursor-default',
                marking && !canToggle && 'opacity-50',
              )}
            >
              <span lang="ja" className="font-hand text-2xl leading-none sm:text-3xl">{k.char}</span>
              <span className="mt-1 text-[0.65rem] opacity-70">{k.romaji}</span>
            </button>
          );
        })}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-washi-400">
        {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
          <li key={s} className="flex items-center gap-1.5">
            <span className={cx('inline-block size-3 rounded-sm border', STATUS_STYLE[s])} aria-hidden="true" />
            {STATUS_LABEL[s]}
          </li>
        ))}
      </ul>
    </section>
  );
}
