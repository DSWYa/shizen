import { useMemo, useState } from 'react';
import type { GrammarPoint, Sentence, VocabularyItem } from '@shizen/engine';
import { content } from '@shizen/engine/content';
import { Button, Card, cx, ListenButton, Pill, ProvenanceBadge, RegisterTag } from '../../components';
import { useJapaneseVoice } from '../../hooks/use-japanese-voice';
import { itemsUsed } from './items-used';
import type { SceneLine } from '@shizen/engine';
import { LinePlayButton, sourceLabel, useMediaRows } from './scene/media';
import { renderPiece, useScript } from '../../hooks/use-script';
import { LearnerWord } from './LearnerWord';

const INTENT_LABEL: Record<VocabularyItem['intent'], { label: string; hint: string }> = {
  active: { label: 'For speaking', hint: 'You will want to say this yourself.' },
  passive: { label: 'For understanding', hint: 'Mostly something you will hear or read.' },
  recognition: { label: 'Just recognise', hint: 'Good to recognise; no need to produce it yet.' },
};

// ---------------------------------------------------------------------------
// Encounter: hear it first, say what you caught, then see it explained.
// ---------------------------------------------------------------------------

export function EncounterStep({ sentence, newItemIds, onDone }: { sentence: Sentence; newItemIds: string[]; onDone: () => void }) {
  const script = useScript();
  const voice = useJapaneseVoice();
  const audio = voice === 'available' || voice === 'loading';
  const [phase, setPhase] = useState<'listen' | 'reveal'>('listen');
  // Without a Japanese voice there is nothing to listen to: start with the text.
  const listening = phase === 'listen' && audio;
  const [caught, setCaught] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const newSet = useMemo(() => new Set(newItemIds), [newItemIds]);
  const token = selected === null ? null : sentence.tokens[selected];
  const tokenVocab = token?.vocabId ? content.vocab.get(token.vocabId) : undefined;
  const tokenGrammar = (token?.grammarIds ?? []).map((g) => content.grammar.get(g)).filter((g): g is GrammarPoint => !!g);

  return (
    <Card tone="raised" className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold text-washi-50">{listening ? 'Listen first' : 'What was said'}</h2>
        <ProvenanceBadge provenance={sentence.provenance} source={sentence.sourceRef?.label} />
        {sentence.registers.map((r) => <RegisterTag key={r} register={r} />)}
      </div>

      {listening ? (
        <div className="space-y-4">
          <p className="text-washi-300">Play it once or twice without reading. Then jot down anything you caught, in English or Japanese. It isn't graded.</p>
          <ListenButton text={sentence.ja} label="Play" />
          <label className="block text-sm text-washi-300">
            What did you catch? <span className="text-washi-500">(optional)</span>
            <textarea
              value={caught}
              onChange={(e) => setCaught(e.target.value)}
              rows={2}
              className="mt-1 w-full rounded-(--radius-control) border border-sumi-500 bg-sumi-700 px-3 py-2 text-washi-50"
            />
          </label>
          <Button onClick={() => setPhase('reveal')}>Show the sentence</Button>
        </div>
      ) : (
        <div className="space-y-4">
          {voice === 'unsupported' && <p className="text-sm text-washi-400">Audio isn't available in this browser, so we start with the text.</p>}
          {voice === 'missing' && <p className="text-sm text-washi-400">No Japanese voice on this device, so this generated sentence starts as text. New words you have real clips for can be heard below.</p>}
          <p lang="ja" className="text-2xl leading-relaxed text-washi-50 sm:text-3xl">
            {sentence.tokens.map((t, i) => {
              const linked = !!t.vocabId || !!t.grammarIds?.length;
              const isNew = (t.vocabId && newSet.has(t.vocabId)) || t.grammarIds?.some((g) => newSet.has(g));
              if (!linked) return <span key={i}>{renderPiece(script.token(t))}</span>;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => setSelected(selected === i ? null : i)}
                  aria-pressed={selected === i}
                  className={cx(
                    'rounded-md px-0.5 underline decoration-dotted underline-offset-[6px] transition-colors',
                    isNew ? 'text-fuji-200 decoration-fuji-400' : 'decoration-washi-500',
                    selected === i && 'bg-fuji-900/60',
                  )}
                >
                  {renderPiece(script.token(t))}
                </button>
              );
            })}
          </p>
          <p className="text-washi-300">{sentence.en}</p>
          {caught.trim() && (
            <p className="text-sm text-washi-400">
              You caught: <span className="text-washi-200">{caught.trim()}</span>
            </p>
          )}
          <div className="min-h-12 rounded-(--radius-control) border border-sumi-600 bg-sumi-850 px-4 py-3 text-sm" aria-live="polite">
            {token ? (
              <div className="space-y-1">
                <p lang="ja" className="text-base text-washi-50">
                  <LearnerWord token={{ ...token, reading: token.reading ?? tokenVocab?.reading }} />
                </p>
                {tokenVocab && <p className="text-washi-200">{tokenVocab.meanings.join('; ')}</p>}
                {tokenGrammar.map((g) => (
                  <p key={g.id} className="text-washi-300">
                    <span lang="ja">{g.pattern}</span>: {g.title}
                  </p>
                ))}
              </div>
            ) : (
              <p className="text-washi-400">Tap an underlined word for its meaning. New ones are highlighted.</p>
            )}
          </div>
          <div className="flex flex-wrap items-start gap-2">
            <ListenButton text={sentence.ja} label="Replay" />
            {newItemIds.map((id) => content.vocab.get(id)).filter((v): v is VocabularyItem => !!v).map((v) => (
              <ListenButton key={v.id} text={v.reading} vocabId={v.id} label={`Hear ${script.word(v).text} in your shows`} realOnly />
            ))}
            <Button onClick={onDone}>Continue</Button>
          </div>
        </div>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Introduce: one new word or grammar point.
// ---------------------------------------------------------------------------

export function IntroduceStep({ itemId, onDone }: { itemId: string; onDone: () => void }) {
  const script = useScript();
  const vocab = content.vocab.get(itemId);
  const grammar = content.grammar.get(itemId);
  const examples = (content.sentencesByItem.get(itemId) ?? []).slice(0, 2);

  return (
    <Card tone="accent" className="space-y-5">
      <Pill tone="fuji">New {vocab ? 'word' : 'pattern'}</Pill>
      {vocab && <VocabIntro v={vocab} />}
      {grammar && <GrammarIntro g={grammar} />}
      {examples.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-medium text-washi-400">In a sentence</h3>
          {examples.map((s) => (
            <div key={s.id} className="flex items-start justify-between gap-3 rounded-(--radius-control) bg-sumi-850/70 px-3 py-2">
              <div>
                <p lang="ja" className="text-lg text-washi-50">{s.tokens.map((t, i) => renderPiece(script.token(t), i))}</p>
                <p className="text-sm text-washi-400">{s.en}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <ProvenanceBadge provenance={s.provenance} />
                <ListenButton text={s.ja} />
              </div>
            </div>
          ))}
        </div>
      )}
      <Button onClick={onDone}>Got it</Button>
    </Card>
  );
}

export function VocabIntro({ v }: { v: VocabularyItem }) {
  const intent = INTENT_LABEL[v.intent];
  const hasKanji = v.written !== v.reading;
  return (
    <div className="space-y-4">
      <div>
        {/* New words start in kana (script stage 0); the usual written form is shown underneath. */}
        <p lang="ja" className="text-3xl leading-snug text-washi-50 sm:text-4xl">{v.reading}</p>
        {hasKanji && (
          <p className="mt-1 text-sm text-washi-400">
            This word also has a kanji spelling. SHIZEN shows it in kana until you read it well in reviews, then
            brings the kanji in gradually, with the kana alongside.
          </p>
        )}
        <p className="mt-3 text-lg text-washi-200">{v.meanings.join('; ')}</p>
        <div className="mt-3"><ListenButton text={v.reading} vocabId={v.id} /></div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Pill tone="neutral" title={intent.hint}>{intent.label}</Pill>
        {v.registers.map((r) => <RegisterTag key={r} register={r} />)}
      </div>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        {v.hearWhen && (
          <div>
            <dt className="text-washi-400">When you'll hear it</dt>
            <dd className="text-washi-200">{v.hearWhen}</dd>
          </div>
        )}
        {v.sayWhen && (
          <div>
            <dt className="text-washi-400">When you'd say it</dt>
            <dd className="text-washi-200">{v.sayWhen}</dd>
          </div>
        )}
      </dl>
      {v.notes && <p className="text-sm text-washi-300">{v.notes}</p>}
    </div>
  );
}

export function GrammarIntro({ g }: { g: GrammarPoint }) {
  return (
    <div className="space-y-4">
      <div>
        <p lang="ja" className="text-3xl text-washi-50">{g.pattern}</p>
        <p className="mt-1 text-lg text-washi-200">{g.title}</p>
      </div>
      <div className="flex flex-wrap gap-2">{g.registers.map((r) => <RegisterTag key={r} register={r} />)}</div>
      <div className="space-y-2 text-washi-300">
        {g.explanation.split(/\n{2,}/).map((para, i) => <p key={i}>{para.replace(/\*\*/g, '')}</p>)}
      </div>
      {g.variants && g.variants.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-medium text-washi-400">How it sounds in real speech</h3>
          <ul className="space-y-2">
            {g.variants.map((v) => (
              <li key={v.form} className="rounded-(--radius-control) bg-sumi-850/70 px-3 py-2">
                <p lang="ja" className="text-washi-50">
                  {v.form}
                  {v.from && <span className="ml-2 text-sm text-washi-400">← {v.from}</span>}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  {v.register.map((r) => <RegisterTag key={r} register={r} />)}
                  {v.note && <span className="text-sm text-washi-300">{v.note}</span>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Produce: write something of your own.
// ---------------------------------------------------------------------------

/** Ways to play with a new word or pattern once the first sentence is written. */
const EXPERIMENTS = [
  'change who or what it is about, and say it again.',
  'turn it into a question (add か, or in casual speech just raise your voice: ？).',
  'switch the style: polite (です／ます) to casual, or the other way round.',
  'make it negative, or put it in the past.',
  'write what someone in your show might say back.',
];

export function ProduceStep({
  itemIds,
  modelSentenceIds,
  modelLines = [],
  onSave,
  onSkip,
}: {
  itemIds: string[];
  modelSentenceIds: string[];
  modelLines?: SceneLine[];
  onSave: (text: string, prompt: string, self: 'confident' | 'unsure') => Promise<void>;
  onSkip: () => void;
}) {
  const script = useScript();
  const [text, setText] = useState('');
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string[]>([]);
  const targets = itemIds.map((id) => {
    const v = content.vocab.get(id);
    const g = content.grammar.get(id);
    return { id, label: v ? v.written : g ? g.pattern : id, sub: v ? v.meanings[0] : g?.title };
  });
  const prompt = `Write a sentence of your own using ${targets.map((t) => t.label).join(' / ')}.`;
  const used = new Set(itemsUsed(text, itemIds));
  const models = modelSentenceIds.map((id) => content.sentences.get(id)).filter((s): s is Sentence => !!s);
  const lineMedia = useMediaRows(modelLines.map((l) => l.mediaId));
  const save = async (self: 'confident' | 'unsure') => {
    setSaving(true);
    try {
      await onSave(text, prompt, self);
      setSaved((list) => [...list, text.trim()]);
      setText('');
      setChecking(false);
    } finally { setSaving(false); }
  };
  const idea = EXPERIMENTS[saved.length % EXPERIMENTS.length]!;

  return (
    <Card tone="raised" className="space-y-5">
      <h2 className="text-lg font-semibold text-washi-50">Make it yours</h2>
      <p className="text-washi-300">
        {saved.length === 0
          ? 'Use at least one of these in a sentence about you. Something true is easier to remember than something made up.'
          : `Now experiment: ${idea}`}
      </p>
      {saved.length > 0 && (
        <ul className="space-y-1">
          {saved.map((t, k) => <li key={k} lang="ja" className="text-washi-200">✓ {t}</li>)}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        {targets.map((t) => (
          <span
            key={t.id}
            className={cx(
              'inline-flex max-w-full items-baseline gap-2 rounded-2xl border px-3 py-1.5 text-sm',
              used.has(t.id) ? 'border-wakatake-500/60 bg-wakatake-900/60' : 'border-sumi-500 bg-sumi-700',
            )}
          >
            {used.has(t.id) && <span aria-label="used">✓</span>}
            <span lang="ja" className="text-base text-washi-50">{t.label}</span>
            {t.sub && <span className="text-washi-300">{t.sub}</span>}
          </span>
        ))}
      </div>
      <textarea
        lang="ja"
        value={text}
        onChange={(e) => { setText(e.target.value); setChecking(false); }}
        rows={3}
        aria-label="Your sentence"
        placeholder="例：わたしはゲームがすきです。"
        className="w-full rounded-(--radius-control) border border-sumi-500 bg-sumi-700 px-3 py-2 text-lg text-washi-50 placeholder:text-washi-500"
      />
      {!checking ? (
        <div className="flex flex-wrap gap-2">
          <Button disabled={!text.trim()} onClick={() => setChecking(true)}>Compare with examples</Button>
          <Button variant={saved.length > 0 ? 'primary' : 'ghost'} onClick={onSkip}>{saved.length > 0 ? 'Done, continue' : 'Skip for today'}</Button>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-washi-400">
            SHIZEN can't reliably judge free sentences yet, so this is a self-check. Compare with these examples. Is your word
            order, particle and ending similar?
          </p>
          {modelLines.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-medium text-washi-400">How it's said in your shows</h3>
              <ul className="space-y-2">
                {modelLines.map((l) => (
                  <li key={`${l.mediaId}:${l.idx}`} className="flex items-start justify-between gap-3 rounded-(--radius-control) bg-sumi-850/70 px-3 py-2">
                    <div>
                      <p lang="ja" className="text-washi-50">{l.tokens.map((t, i) => renderPiece(script.token(t), i))}</p>
                      {l.translation && <p className="text-sm text-washi-400">{l.translation}</p>}
                      <p className="mt-1"><ProvenanceBadge provenance="authentic" source={sourceLabel(lineMedia.get(l.mediaId), l.start_ms)} /></p>
                    </div>
                    {l.playable && <LinePlayButton mediaId={l.mediaId} start_ms={l.start_ms} end_ms={l.end_ms} />}
                  </li>
                ))}
              </ul>
              <h3 className="text-sm font-medium text-washi-400">Examples written for SHIZEN</h3>
            </div>
          )}
          <ul className="space-y-2">
            {models.map((s) => (
              <li key={s.id} className="rounded-(--radius-control) bg-sumi-850/70 px-3 py-2">
                <p lang="ja" className="text-washi-50">{s.tokens.map((t, i) => renderPiece(script.token(t), i))}</p>
                <p className="text-sm text-washi-400">{s.en}</p>
              </li>
            ))}
          </ul>
          {used.size === 0 && <p className="text-sm text-kohaku-300">It looks like none of the new items appear yet. That's fine, but try fitting one in.</p>}
          <div className="flex flex-wrap gap-2">
            <Button disabled={saving} onClick={() => void save('confident')}>Looks right, save it</Button>
            <Button variant="secondary" disabled={saving} onClick={() => void save('unsure')}>Not sure, save it anyway</Button>
            <Button variant="ghost" onClick={() => setChecking(false)}>Edit</Button>
          </div>
        </div>
      )}
    </Card>
  );
}
