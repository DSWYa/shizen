import type { SentenceToken } from '@shizen/engine';
import { isWordToken } from '@shizen/engine/media/index';
import { renderPiece, type Script } from '../../hooks/use-script';

const HAS_KANJI = /[㐀-鿿々]/;

export interface TokenTextProps {
  tokens: SentenceToken[];
  known: ReadonlySet<string>;
  /** Learning mode: furigana on unfamiliar kanji words and highlighted new vocabulary. */
  learning?: boolean;
  /**
   * Kana first: write each word as this learner should see it (kana until it's
   * read well in reviews). Without it the line is shown exactly as written.
   */
  script?: Script;
  onToken?: (token: SentenceToken) => void;
}

/** Renders a line from its tokens; every word token is a button that opens its details. */
export function TokenText({ tokens, known, learning = false, script, onToken }: TokenTextProps) {
  const show = (t: SentenceToken, i: number) => {
    if (script) return renderPiece(script.token(t), i);
    const isKnown = !!t.vocabId && known.has(t.vocabId);
    return learning && !isKnown && !!t.reading && HAS_KANJI.test(t.surface)
      ? <ruby>{t.surface}<rt className="text-[0.6em] text-violet-200/70">{t.reading}</rt></ruby>
      : t.surface;
  };
  return (
    <>
      {tokens.map((t, i) => {
        if (t.surface === '\n') return <br key={i} />;
        if (!isWordToken(t) || !onToken) return <span key={i}>{show(t, i)}</span>;
        const isKnown = !!t.vocabId && known.has(t.vocabId);
        const isNew = !!t.vocabId && !isKnown;
        const cls = [
          'rounded-sm px-px transition hover:bg-violet-500/20 focus-visible:outline-1 focus-visible:outline-violet-400',
          learning && isNew ? 'text-violet-200 underline decoration-violet-400/70 decoration-2 underline-offset-4' : '',
          learning && !t.vocabId ? 'decoration-white/20 underline decoration-dotted underline-offset-4' : '',
        ].join(' ');
        return (
          <button
            key={i}
            type="button"
            className={cls}
            onClick={(e) => { e.stopPropagation(); onToken(t); }}
          >
            {show(t, i)}
          </button>
        );
      })}
    </>
  );
}
