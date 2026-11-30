import { useMemo, useState } from 'react';
import type { SceneAnchor, Sentence, SentenceToken } from '@shizen/engine';
import { content } from '@shizen/engine/content';
import { Button, Card, ListenButton, Pill, ProvenanceBadge, RegisterTag } from '../../../components';
import { useJapaneseVoice } from '../../../hooks/use-japanese-voice';
import { GlossView } from '../../media/Gloss';
import { TokenText } from '../../media/TokenText';
import { useScript } from '../../../hooks/use-script';
import { LearnerWord } from '../LearnerWord';
import { Breakdown } from './Breakdown';
import { ScenePlayer, sourceLabel, useClipData } from './media';

type Phase = 'listen' | 'text' | 'breakdown';

/** Tokens and meaning of the anchor, whichever kind it is. */
export function useAnchor(anchor: SceneAnchor) {
  const clipData = useClipData(anchor.kind === 'clip' ? anchor.clip : EMPTY_CLIP);
  if (anchor.kind === 'sentence') {
    const s = content.sentences.get(anchor.sentenceId) as Sentence | undefined;
    return { loading: false, sentence: s ?? null, clip: null, tokens: s?.tokens ?? [], english: s?.en ?? null, media: undefined, videoUrl: null, machine: false };
  }
  const tokens: SentenceToken[] = clipData.segments.flatMap((sg, i) => [...(i > 0 ? [{ surface: '\n' }] : []), ...(sg.tokens ?? [{ surface: sg.text }])]);
  const english = [...new Set(clipData.segments.map((sg) => sg.translation).filter((t): t is string => !!t))].join(' ') || null;
  return {
    loading: clipData.loading, sentence: null, clip: anchor.clip, tokens, english, media: clipData.media,
    videoUrl: clipData.videoUrl, machine: clipData.media?.transcript_format === 'whisper',
  };
}
const EMPTY_CLIP = { mediaId: '', segmentIdxs: [], start_ms: 0, end_ms: 0, text: '', newItemIds: [], otherUnknown: 0 };

/**
 * The lesson's centre: hear the scene cold, then read it, then see what it means,
 * then go through every word.
 */
export function SceneStep({ anchor, newItemIds, grammarIds, known, playable, onDone }: {
  anchor: SceneAnchor;
  newItemIds: string[];
  grammarIds: string[];
  known: ReadonlySet<string>;
  playable: ReadonlySet<string> | null;
  onDone: () => void;
}) {
  const script = useScript();
  const a = useAnchor(anchor);
  const voice = useJapaneseVoice();
  const [rawPhase, setPhase] = useState<Phase>('listen');
  const [caught, setCaught] = useState('');
  const [played, setPlayed] = useState(false);
  const [showEnglish, setShowEnglish] = useState(false);
  const [selected, setSelected] = useState<SentenceToken | null>(null);
  const lineTokens = useMemo(() => a.tokens.filter((t) => t.surface !== '\n'), [a.tokens]);

  if (a.loading) return <p className="py-12 text-center text-washi-400">Loading the scene…</p>;
  if (anchor.kind === 'clip' && !a.media) {
    return <Card className="space-y-3"><p>That episode is no longer in your library.</p><Button onClick={onDone}>Continue</Button></Card>;
  }

  const canHear = a.clip ? !!a.videoUrl || !!playable?.has(a.clip.mediaId) : voice === 'available' || voice === 'loading';
  // With nothing to hear, the scene starts with the text.
  const phase: Phase = rawPhase === 'listen' && !canHear ? 'text' : rawPhase;
  const listening = phase === 'listen';
  const selectedVocab = selected?.vocabId ? content.vocab.get(selected.vocabId) : undefined;

  const player = a.clip ? (
    <ScenePlayer clip={a.clip} videoUrl={a.videoUrl} playable={!!playable?.has(a.clip.mediaId)} onPlayed={() => setPlayed(true)} />
  ) : a.sentence && canHear ? (
    <ListenButton text={a.sentence.ja} label="Play" />
  ) : null;

  return (
    <Card tone="raised" className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold text-washi-50">
          {listening ? 'Listen first' : phase === 'breakdown' ? 'Breaking it down' : "Today's scene"}
        </h2>
        {a.clip ? (
          <ProvenanceBadge provenance="authentic" source={sourceLabel(a.media, a.clip.start_ms)} />
        ) : a.sentence ? (
          <>
            <ProvenanceBadge provenance={a.sentence.provenance} source={a.sentence.sourceRef?.label} />
            {a.sentence.registers.map((r) => <RegisterTag key={r} register={r} />)}
          </>
        ) : null}
        {a.machine && <Pill tone="kohaku" title="Transcribed by speech recognition; lines can be misheard.">Machine transcript</Pill>}
      </div>

      {player}

      {listening ? (
        <div className="space-y-3">
          <p className="text-washi-300">
            Play it two or three times without reading. What's going on? Any word you catch counts. Guessing first makes the
            explanation stick better.
          </p>
          <label className="block text-sm text-washi-300">
            What did you catch? <span className="text-washi-500">(optional, not graded)</span>
            <textarea value={caught} onChange={(e) => setCaught(e.target.value)} rows={2}
              className="mt-1 w-full rounded-(--radius-control) border border-sumi-500 bg-sumi-700 px-3 py-2 text-washi-50" />
          </label>
          <Button variant={played || !a.clip ? 'primary' : 'secondary'} onClick={() => setPhase('text')}>Show the Japanese</Button>
        </div>
      ) : (
        <div className="space-y-4">
          <p lang="ja" className="text-2xl leading-relaxed text-washi-50 sm:text-3xl">
            <TokenText tokens={a.tokens} known={known} learning script={script} onToken={setSelected} />
          </p>
          {caught.trim() && <p className="text-sm text-washi-400">You caught: <span className="text-washi-200">{caught.trim()}</span></p>}

          {phase === 'text' && (
            <>
              {selected && (
                <div className="rounded-(--radius-control) border border-sumi-600 bg-sumi-850 px-4 py-3 text-sm" aria-live="polite">
                  <p lang="ja" className="text-base text-washi-50">
                    <LearnerWord token={selected} />
                  </p>
                  {selectedVocab ? <p className="text-washi-200">{selectedVocab.meanings.join('; ')}</p>
                    : selected.gloss ? <GlossView gloss={selected.gloss} />
                      : <p className="text-washi-400">Explained in the breakdown.</p>}
                </div>
              )}
              {a.english ? (
                showEnglish ? (
                  <div className="space-y-1">
                    <p className="text-washi-100">{a.english}</p>
                    {a.clip && (
                      <p className="text-xs text-washi-500">
                        From {a.media?.translation_source ?? 'the English subtitles in your release'}: adapted for reading, so it
                        gives the meaning, not a word-for-word match.
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-washi-400">Read it, tap any word you want, and try to work out the meaning before you look.</p>
                )
              ) : (
                <p className="text-xs text-washi-500">There's no English line for this scene; the breakdown covers every word.</p>
              )}
              <div className="flex flex-wrap gap-2">
                {a.english && !showEnglish && <Button variant="secondary" onClick={() => setShowEnglish(true)}>Show the meaning</Button>}
                <Button onClick={() => { setShowEnglish(true); setPhase('breakdown'); }}>Break it down</Button>
              </div>
            </>
          )}

          {phase === 'breakdown' && (
            <>
              {a.english && <p className="text-washi-200">{a.english}</p>}
              <Breakdown tokens={lineTokens} known={known} newItemIds={newItemIds} grammarIds={grammarIds} />
              <Button onClick={onDone}>Continue</Button>
            </>
          )}
          {a.machine && <p className="text-xs text-washi-500">This line came from speech recognition and may be misheard.</p>}
        </div>
      )}
    </Card>
  );
}
