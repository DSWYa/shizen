import { useState } from 'react';
import type { SceneLine, Sentence, SentenceToken } from '@shizen/engine';
import { content } from '@shizen/engine/content';
import { Button, Card, cx, ListenButton, ProvenanceBadge, RegisterTag } from '../../../components';
import { useJapaneseVoice } from '../../../hooks/use-japanese-voice';
import { LinePlayButton, sourceLabel, useMediaRows } from './media';
import { renderPiece, useScript } from '../../../hooks/use-script';

type Item =
  | { kind: 'line'; line: SceneLine }
  | { kind: 'sentence'; sentence: Sentence };

const label = (id: string) => {
  const v = content.vocab.get(id);
  return v ? { ja: v.written, reading: v.reading, en: v.meanings[0] ?? '' } : null;
};

function Highlighted({ tokens, targets }: { tokens: readonly SentenceToken[]; targets: ReadonlySet<string> }) {
  const script = useScript();
  return (
    <>
      {tokens.map((t, i) => (
        <span key={i} className={cx(t.vocabId && targets.has(t.vocabId) && 'rounded bg-fuji-900/70 px-0.5 text-fuji-200 underline decoration-fuji-400 underline-offset-4')}>
          {renderPiece(script.token(t))}
        </span>
      ))}
    </>
  );
}

/**
 * Ear training: the lesson's words in other real lines, in other voices.
 * Each line: listen without text, say whether you caught the word, then check.
 * Nothing here is graded or scheduled; it's practice for the ear.
 */
export function EarStep({ lines, sentenceIds, targetIds, onDone }: {
  lines: SceneLine[]; sentenceIds: string[]; targetIds: string[]; onDone: () => void;
}) {
  const items: Item[] = [
    ...lines.map((line) => ({ kind: 'line' as const, line })),
    ...sentenceIds.map((id) => content.sentences.get(id)).filter((s): s is Sentence => !!s).map((sentence) => ({ kind: 'sentence' as const, sentence })),
  ];
  const media = useMediaRows(lines.map((l) => l.mediaId));
  const voice = useJapaneseVoice();
  const [i, setI] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [caught, setCaught] = useState(0);
  const [answered, setAnswered] = useState(0);
  const targets = new Set(targetIds);

  if (i >= items.length) {
    return (
      <Card tone="raised" className="space-y-3">
        <h2 className="text-lg font-semibold text-washi-50">Ear training done</h2>
        <p className="text-washi-300">
          {answered > 0 ? `You caught the word in ${caught} of ${answered} lines. ` : ''}
          Each voice you hear it in makes the next one easier to recognise.
        </p>
        <Button onClick={onDone}>Continue</Button>
      </Card>
    );
  }

  const item = items[i]!;
  const hits = item.kind === 'line' ? item.line.targetIds : item.sentence.vocabIds.filter((v) => targets.has(v));
  const canHear = item.kind === 'line' ? item.line.playable : voice === 'available' || voice === 'loading';
  const next = (heard: boolean | null) => {
    if (heard !== null) { setAnswered((n) => n + 1); if (heard) setCaught((n) => n + 1); }
    setRevealed(true);
  };

  return (
    <Card tone="raised" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-washi-50">Train your ear</h2>
        <span className="text-sm text-washi-400">{i + 1} / {items.length}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {item.kind === 'line'
          ? <ProvenanceBadge provenance="authentic" source={sourceLabel(media.get(item.line.mediaId), item.line.start_ms)} />
          : <><ProvenanceBadge provenance={item.sentence.provenance} />{item.sentence.registers.map((r) => <RegisterTag key={r} register={r} />)}</>}
      </div>

      <p className="text-washi-300">
        Listen for{' '}
        {hits.map((id, k) => {
          const l = label(id);
          return l ? (
            <span key={id}>{k > 0 && ' and '}<span lang="ja" className="text-lg text-fuji-200">{l.reading}</span> <span className="text-washi-400">({l.en})</span></span>
          ) : null;
        })}
        {canHear ? '. Play it as many times as you like.' : '. There is no audio for this one on this device, so read it aloud instead.'}
      </p>

      <div className="flex flex-wrap items-start gap-2">
        {item.kind === 'line' && item.line.playable && (
          <LinePlayButton key={`${item.line.mediaId}:${item.line.idx}`} mediaId={item.line.mediaId} start_ms={item.line.start_ms} end_ms={item.line.end_ms} />
        )}
        {item.kind === 'sentence' && canHear && <ListenButton key={item.sentence.id} text={item.sentence.ja} label="Play" />}
      </div>

      {!revealed && canHear ? (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => next(true)}>I heard it</Button>
          <Button variant="secondary" onClick={() => next(false)}>Didn't catch it</Button>
        </div>
      ) : (
        <div className="space-y-3">
          <p lang="ja" className="text-2xl leading-relaxed text-washi-50">
            <Highlighted tokens={item.kind === 'line' ? item.line.tokens : item.sentence.tokens} targets={targets} />
          </p>
          {item.kind === 'line' ? (
            item.line.translation ? <p className="text-washi-300">{item.line.translation}</p> : <p className="text-xs text-washi-500">No English line for this one.</p>
          ) : (
            <p className="text-washi-300">{item.sentence.en}</p>
          )}
          {item.kind === 'line' && item.line.otherUnknown > 0 && (
            <p className="text-xs text-washi-500">
              It has {item.line.otherUnknown} word{item.line.otherUnknown === 1 ? '' : 's'} you haven't learned yet; catching the target is enough.
            </p>
          )}
          <Button onClick={() => { setI(i + 1); setRevealed(false); }}>{i + 1 < items.length ? 'Next line' : 'Finish'}</Button>
        </div>
      )}
    </Card>
  );
}
