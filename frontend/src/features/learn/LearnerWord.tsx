import type { SentenceToken } from '@shizen/engine';
import { renderPiece, useScript } from '../../hooks/use-script';

/** A tapped word as the learner should see it: kana until it's read well, with the reading once kanji appear. */
export function LearnerWord({ token }: { token: Pick<SentenceToken, 'surface' | 'reading' | 'vocabId'> }) {
  const script = useScript();
  const p = script.token(token);
  return (
    <>
      {renderPiece(p)}
      {!p.kana && !p.ruby && token.reading && token.reading !== token.surface && <span className="ml-2 text-washi-400">{token.reading}</span>}
    </>
  );
}
