import type { TokenGloss } from '@shizen/engine';
import { DICTIONARY_CREDIT } from './dictionary-credit';

/** A dictionary meaning for a media word that isn't in SHIZEN's word list. */
export function GlossView({ gloss, dark = false }: { gloss: TokenGloss; dark?: boolean }) {
  return (
    <div className="space-y-1 text-sm">
      <p className={dark ? 'text-violet-200/60' : 'text-washi-400'}>
        Dictionary form: <span lang="ja">{gloss.w}</span>
        {gloss.r && gloss.r !== gloss.w ? <span lang="ja"> ({gloss.r})</span> : null}
      </p>
      <ol className="list-decimal space-y-0.5 pl-5">
        {gloss.m.map((m, i) => <li key={i}>{m}</li>)}
      </ol>
      <p className={`text-xs ${dark ? 'text-violet-200/40' : 'text-washi-500'}`}>
        Not in SHIZEN's lessons yet. Meaning from{' '}
        <a href={DICTIONARY_CREDIT.url} target="_blank" rel="noreferrer" className="underline">{DICTIONARY_CREDIT.text}</a>
        , matched by the word's dictionary form, so it can pick the wrong sense.
      </p>
    </div>
  );
}
