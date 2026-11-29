import type { SentenceToken } from '@shizen/engine';
import { isWordToken } from '@shizen/engine/media/index';

const HAS_KANJI = /[㐀-鿿々]/;

export interface TokenTextProps {
  tokens: SentenceToken[];
  known: ReadonlySet<string>;
  /** Learning mode: furigana on unfamiliar kanji words and highlighted new vocabulary. */
  learning?: boolean;
  onToken?: (token: SentenceToken) => void;
}

/** Renders a line from its tokens; every word token is a button that opens its details. */
export function TokenText({ tokens, known, learning = false, onToken }: TokenTextProps) {
  return (
    <>
      {tokens.map((t, i) => {
        if (t.surface === '\n') return <br key={i} />;
        if (!isWordToken(t) || !onToken) return <span key={i}>{t.surface}</span>;
        const isKnown = !!t.vocabId && known.has(t.vocabId);
        const isNew = !!t.vocabId && !isKnown;
        const showRuby = learning && !isKnown && !!t.reading && HAS_KANJI.test(t.surface);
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
            {showRuby ? <ruby>{t.surface}<rt className="text-[0.6em] text-violet-200/70">{t.reading}</rt></ruby> : t.surface}
          </button>
        );
      })}
    </>
  );
}
