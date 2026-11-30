import { useCallback, useEffect, useRef, useState } from 'react';
import { checkScenarioResponse, type ConversationSessionRow, type Scenario, type ScenarioMatch } from '@shizen/engine';
import { content, scenarioLineTokens } from '@shizen/engine/content';
import { useScript } from '../../../hooks/use-script';
import { Button, ButtonLink, Card, cx, RegisterTag, VoiceMissingNote } from '../../../components';
import { useJapaneseVoice } from '../../../hooks/use-japanese-voice';
import { speakJapanese } from '../speech';
import { showSlots } from './slots';
import { useSpeechInput } from './speech-input';

/** Answers that look the same once written kana first (一人です / ひとりです) are listed once. */
function uniqueShown<T extends { ja: string }>(answers: readonly T[], write: (ja: string) => string): T[] {
  const seen = new Set<string>();
  return answers.filter((a) => { const k = write(a.ja); if (seen.has(k)) return false; seen.add(k); return true; });
}

/** Kana first: a conversation line written with kanji only for words the learner reads well. */
function useLineWriter() {
  const script = useScript();
  return (ja: string) => {
    const tokens = scenarioLineTokens(ja);
    return tokens ? script.text(tokens) : ja;
  };
}
import { saveConversation, startConversation, type Turn } from './talk-repo';

type Phase =
  | { kind: 'answer'; hinted: boolean; showHow: boolean }
  | { kind: 'feedback'; text: string; via: 'voice' | 'typed'; match: ScenarioMatch; hinted: boolean };

interface Bubble { speaker: 'partner' | 'learner'; ja: string; en?: string; ok?: boolean | null; note?: string }

export function ConversationPlayer({ scenario, onExit }: { scenario: Scenario; onExit: () => void }) {
  const write = useLineWriter();
  const [pos, setPos] = useState(0);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [phase, setPhase] = useState<Phase>({ kind: 'answer', hinted: false, showHow: false });
  const [text, setText] = useState('');
  const voice = useJapaneseVoice();
  const hasVoice = voice === 'available';
  const [voiceOn, setVoiceOn] = useState(true);
  const [voiceHelp, setVoiceHelp] = useState(false);
  const [row, setRow] = useState<ConversationSessionRow | null>(null);
  const [showEnglish, setShowEnglish] = useState<Set<number>>(new Set());
  const started = useRef(false);
  const endRef = useRef<HTMLDivElement>(null);
  const viaVoice = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void startConversation(scenario.id).then(setRow);
  }, [scenario.id]);

  // Partner lines play out automatically until it's the learner's turn.
  useEffect(() => {
    const turn = scenario.turns[pos];
    if (!turn || turn.speaker !== 'partner' || !row) return;
    const t = setTimeout(() => {
      setBubbles((b) => [...b, { speaker: 'partner', ja: turn.ja ?? '', en: turn.en }]);
      setTurns((ts) => [...ts, { speaker: 'partner', text: turn.ja ?? '', ok: null }]);
      if (voiceOn && turn.ja) speakJapanese(turn.ja);
      setPos((p) => p + 1);
    }, pos === 0 ? 150 : 700);
    return () => clearTimeout(t);
  }, [pos, scenario, row, voiceOn]);

  const done = pos >= scenario.turns.length;
  // Save after each exchange (and once more when finished), so nothing is lost mid-way.
  const rowRef = useRef<ConversationSessionRow | null>(null);
  useEffect(() => { rowRef.current = row; }, [row]);
  useEffect(() => {
    const current = rowRef.current;
    if (!current || current.completed_at) return;
    void saveConversation(current, turns, done).then((r) => { if (done) setRow(r); });
  }, [turns, done]);
  useEffect(() => { endRef.current?.scrollIntoView?.({ block: 'end', behavior: 'smooth' }); }, [bubbles, phase]);

  const turn = scenario.turns[pos];
  const learnerTurn = turn?.speaker === 'learner' ? turn : null;

  const submit = useCallback((input: string, via: 'voice' | 'typed') => {
    if (!learnerTurn || !input.trim()) return;
    const match = checkScenarioResponse(learnerTurn, input, { content });
    setPhase((p) => ({ kind: 'feedback', text: input.trim(), via, match, hinted: p.kind === 'answer' ? p.hinted : false }));
  }, [learnerTurn]);

  const speech = useSpeechInput(useCallback((t: string) => { viaVoice.current = true; setText(t); submit(t, 'voice'); }, [submit]));

  const commit = (ok: boolean | null, label: string) => {
    if (phase.kind !== 'feedback') return;
    const notes = [phase.via === 'voice' ? 'spoken' : null, phase.hinted ? 'after hint' : null, label || null].filter(Boolean).join(' · ');
    setBubbles((b) => [...b, { speaker: 'learner', ja: phase.text, ok, note: notes }]);
    setTurns((ts) => [...ts, { speaker: 'learner', text: phase.text, ok, note: notes }]);
    setText('');
    setPhase({ kind: 'answer', hinted: false, showHow: false });
    setPos((p) => p + 1);
  };
  const skip = () => {
    setTurns((ts) => [...ts, { speaker: 'learner', text: '', ok: null, note: 'skipped' }]);
    setBubbles((b) => [...b, { speaker: 'learner', ja: '…', ok: null, note: 'skipped' }]);
    setText('');
    setPhase({ kind: 'answer', hinted: false, showHow: false });
    setPos((p) => p + 1);
  };

  const learnerResults = turns.filter((t) => t.speaker === 'learner');
  const okCount = learnerResults.filter((t) => t.ok).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-washi-50">{scenario.title}</h2>
          <p className="text-sm text-washi-400">{scenario.setting}</p>
        </div>
        <div className="flex gap-2">
          {hasVoice && (
            <Button variant="ghost" size="sm" aria-pressed={voiceOn} onClick={() => setVoiceOn(!voiceOn)}>
              {voiceOn ? 'Voice on' : 'Voice off'}
            </Button>
          )}
          {voice === 'missing' && (
            <Button variant="ghost" size="sm" aria-expanded={voiceHelp} onClick={() => setVoiceHelp(!voiceHelp)}>
              No voice
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={onExit}>Leave</Button>
        </div>
      </div>

      {voiceHelp && <VoiceMissingNote />}

      <ol className="space-y-3" aria-live="polite">
        {bubbles.map((b, i) => (
          <li key={i} className={cx('flex', b.speaker === 'learner' ? 'justify-end' : 'justify-start')}>
            <div
              className={cx(
                'max-w-[85%] rounded-2xl px-4 py-2.5',
                b.speaker === 'partner' ? 'rounded-bl-sm bg-sumi-750 text-washi-50' : 'rounded-br-sm bg-fuji-900/70 text-washi-50',
              )}
            >
              <p lang="ja" className="text-lg">{b.speaker === 'partner' ? write(b.ja) : b.ja}</p>
              {b.speaker === 'partner' && (
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
                  {showEnglish.has(i) ? (
                    <span className="text-washi-300">{b.en}</span>
                  ) : (
                    <button type="button" className="text-washi-400 underline-offset-2 hover:underline" onClick={() => setShowEnglish(new Set(showEnglish).add(i))}>
                      Show English
                    </button>
                  )}
                  {hasVoice && (
                    <button type="button" className="text-washi-400 hover:text-washi-100" onClick={() => speakJapanese(b.ja)} aria-label={`Replay: ${b.ja}`}>
                      ▶ Replay
                    </button>
                  )}
                </div>
              )}
              {b.speaker === 'learner' && b.note && <p className="mt-1 text-xs text-washi-400">{b.ok ? '✓ ' : ''}{b.note}</p>}
            </div>
          </li>
        ))}
      </ol>

      {learnerTurn && (
        <Card tone="raised" className="space-y-4">
          <p className="text-washi-200"><span className="text-washi-400">Your turn: </span>{learnerTurn.en}</p>

          {phase.kind === 'answer' ? (
            <>
              {phase.showHow && (
                <ul className="space-y-1.5 rounded-(--radius-control) bg-sumi-850 px-3 py-2">
                  {uniqueShown(learnerTurn.accepted ?? [], write).map((a) => (
                    <li key={a.ja}>
                      <span lang="ja" className="text-washi-50">{showSlots(write(a.ja))}</span>
                      {a.note && <span className="ml-2 text-xs text-washi-400">{a.note}</span>}
                    </li>
                  ))}
                </ul>
              )}
              <form
                className="flex flex-col gap-2 sm:flex-row"
                onSubmit={(e) => { e.preventDefault(); submit(text, viaVoice.current ? 'voice' : 'typed'); }}
              >
                <input
                  lang="ja"
                  value={speech.listening ? speech.interim || text : text}
                  onChange={(e) => { viaVoice.current = false; setText(e.target.value); }}
                  aria-label="Your reply in Japanese"
                  placeholder="日本語で…"
                  autoComplete="off"
                  className="min-h-12 flex-1 rounded-(--radius-control) border border-sumi-500 bg-sumi-700 px-3 text-lg text-washi-50 placeholder:text-washi-500"
                />
                <div className="flex gap-2">
                  {speech.supported && (
                    <Button
                      variant={speech.listening ? 'primary' : 'secondary'}
                      onClick={() => (speech.listening ? speech.stop() : speech.start())}
                      aria-pressed={speech.listening}
                    >
                      {speech.listening ? '● Listening…' : '🎤 Speak'}
                    </Button>
                  )}
                  <Button type="submit" disabled={!text.trim()}>Reply</Button>
                </div>
              </form>
              {speech.error && <p role="alert" className="text-sm text-kohaku-300">{speech.error}</p>}
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {!phase.showHow && (
                  <button type="button" className="text-washi-400 hover:text-washi-100" onClick={() => setPhase({ kind: 'answer', hinted: true, showHow: true })}>
                    Show me how
                  </button>
                )}
                <button type="button" className="text-washi-400 hover:text-washi-100" onClick={skip}>Skip this turn</button>
              </div>
              {speech.supported && (
                <p className="text-xs text-washi-500">
                  Speaking uses your browser's speech recognition. It writes down what it hears; it can mishear, and it can't judge your pronunciation.
                </p>
              )}
            </>
          ) : (
            <Feedback phase={phase} turn={learnerTurn} onAccept={commit} onRetry={() => setPhase({ kind: 'answer', hinted: phase.hinted, showHow: false })} />
          )}
        </Card>
      )}

      {done && (
        <Card tone="accent" className="space-y-3 text-center">
          <p lang="ja" aria-hidden="true" className="font-mincho text-4xl text-fuji-300">よくできました</p>
          <h3 className="text-lg font-semibold text-washi-50">Conversation finished</h3>
          <p className="text-washi-300">
            {okCount} of {learnerResults.length} replies got your meaning across
            {learnerResults.some((t) => t.note?.includes('spoken')) ? ', some of them spoken' : ''}.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={onExit}>Pick another</Button>
            <ButtonLink to="/learn" variant="secondary">Back to Learn</ButtonLink>
          </div>
        </Card>
      )}
      <div ref={endRef} />
    </div>
  );
}

function Feedback({
  phase, turn, onAccept, onRetry,
}: {
  phase: Extract<Phase, { kind: 'feedback' }>;
  turn: Scenario['turns'][number];
  onAccept: (ok: boolean | null, label: string) => void;
  onRetry: () => void;
}) {
  const write = useLineWriter();
  const { match } = phase;
  const accepted = turn.accepted ?? [];
  const others = accepted.filter((_, i) => i !== match.matchedIndex);
  const matched = match.matchedIndex !== null ? accepted[match.matchedIndex] : undefined;
  const ok = match.check.correct;
  return (
    <div className="space-y-4">
      <p lang="ja" className="text-lg text-washi-50">
        <span className="mr-2 text-sm text-washi-400">You said</span>{phase.text}
      </p>
      {ok ? (
        <div className="space-y-1">
          <p className="font-medium text-wakatake-300">✓ That works.</p>
          {matched?.note && <p className="text-sm text-washi-300">{matched.note}</p>}
          {matched && <div className="flex flex-wrap gap-1.5">{matched.registers.map((r) => <RegisterTag key={r} register={r} />)}</div>}
        </div>
      ) : (
        <div className="space-y-2">
          <p className="font-medium text-kohaku-300">Not quite what SHIZEN expected.</p>
          {match.check.errors.length > 0 && (
            <ul className="list-inside list-disc text-sm text-washi-300">
              {match.check.errors.map((e, i) => <li key={i}>{e.note}</li>)}
            </ul>
          )}
          <p className="text-xs text-washi-500">The checker only knows a few phrasings, so a correct reply can be missed. If you're sure yours works, count it.</p>
        </div>
      )}
      {others.length > 0 && (
        <div>
          <p className="mb-1 text-sm text-washi-400">{ok ? 'Other natural ways to say it' : 'Ways to say it'}</p>
          <ul className="space-y-1.5">
            {uniqueShown(others, write).map((a) => (
              <li key={a.ja} className="rounded-(--radius-control) bg-sumi-850 px-3 py-2">
                <span lang="ja" className="text-washi-50">{showSlots(write(a.ja))}</span>
                {a.note && <span className="block text-xs text-washi-400">{a.note}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {ok ? (
          <Button onClick={() => onAccept(true, '')}>Continue</Button>
        ) : (
          <>
            <Button onClick={onRetry}>Try again</Button>
            <Button variant="secondary" onClick={() => onAccept(true, 'counted by you')}>Mine works, count it</Button>
            <Button variant="ghost" onClick={() => onAccept(false, 'moved on')}>Move on</Button>
          </>
        )}
      </div>
    </div>
  );
}
