import type { SceneAnchor } from '@shizen/engine';
import { Button, Card, ListenButton } from '../../../components';
import { useJapaneseVoice } from '../../../hooks/use-japanese-voice';
import { TokenText } from '../../media/TokenText';
import { useScript } from '../../../hooks/use-script';
import { ScenePlayer } from './media';
import { useAnchor } from './SceneStep';

/** The scene once more, at full speed, now that every word in it has been explained. */
export function RelistenStep({ anchor, known, playable, onDone }: {
  anchor: SceneAnchor; known: ReadonlySet<string>; playable: ReadonlySet<string> | null; onDone: () => void;
}) {
  const script = useScript();
  const a = useAnchor(anchor);
  const voice = useJapaneseVoice();
  if (a.loading) return <p className="py-12 text-center text-washi-400">Loading the scene…</p>;
  const canHear = a.clip ? !!a.videoUrl || !!playable?.has(a.clip.mediaId) : voice === 'available' || voice === 'loading';

  return (
    <Card tone="accent" className="space-y-5">
      <h2 className="text-lg font-semibold text-washi-50">Back to the scene</h2>
      <p className="text-washi-300">
        {canHear
          ? 'Listen once more at full speed. Try following it without reading, then check against the text.'
          : 'Read it once more, aloud if you can. Every word in it is one you have now seen explained.'}
      </p>
      {a.clip ? (
        <ScenePlayer clip={a.clip} videoUrl={a.videoUrl} playable={!!playable?.has(a.clip.mediaId)} onPlayed={() => undefined} />
      ) : a.sentence && canHear ? (
        <ListenButton text={a.sentence.ja} label="Play" />
      ) : null}
      <details className="text-washi-300">
        <summary className="cursor-pointer text-sm text-washi-400">Show the text</summary>
        <p lang="ja" className="mt-2 text-2xl leading-relaxed text-washi-50"><TokenText tokens={a.tokens} known={known} script={script} /></p>
        {a.english && <p className="mt-1">{a.english}</p>}
      </details>
      <Button onClick={onDone}>Finish</Button>
    </Card>
  );
}
