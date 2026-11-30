import { useState } from 'react';
import { useJapaneseVoice } from '../hooks/use-japanese-voice';
import { formatTimestamp } from '@shizen/engine/media/index';
import { playLine } from '../services/lesson-audio';
import { speakJapanese, voiceHelp } from '../services/speech';
import { useWordLines, type PlayableLine } from '../services/word-audio';
import { Button } from './Button';

/**
 * Listen to Japanese.
 *
 * With `vocabId`, it plays a real line from the learner's own episodes where the
 * word is said (each press moves to the next line), and shows that line and
 * where it is from. Otherwise, or when there is no such line, it uses the
 * device's Japanese voice. Without either it explains what's missing instead
 * of failing silently. `realOnly` renders nothing unless a real line exists.
 */
export function ListenButton({ text, vocabId, label = 'Listen', realOnly = false }: { text: string; vocabId?: string; label?: string; realOnly?: boolean }) {
  const voice = useJapaneseVoice();
  const lines = useWordLines(vocabId);
  const [turn, setTurn] = useState(0);
  const [playing, setPlaying] = useState<PlayableLine | null>(null);
  const [help, setHelp] = useState(false);

  const real = lines && lines.length > 0 ? lines : null;
  if (!real && (voice === 'unsupported' || realOnly)) return null;
  // A generated sentence has no real recording: without a voice the button could never play.
  if (!real && !vocabId && voice === 'missing') return null;

  const onClick = async () => {
    setHelp(false);
    if (real) {
      const line = real[turn % real.length]!;
      setTurn(turn + 1);
      if (await playLine(line.mediaId, line.start_ms, line.end_ms)) {
        setPlaying(line);
        return;
      }
    }
    setPlaying(null);
    if (speakJapanese(text) !== 'spoken') setHelp(true);
  };

  return (
    <span className="inline-flex max-w-full flex-col items-start gap-1">
      <Button variant="secondary" size="sm" aria-label={`${label}: ${text}`} onClick={() => void onClick()}>
        <span aria-hidden="true">▶</span> {label}
        {real ? (
          <span className="text-xs opacity-70"> (real clip{real.length > 1 ? ` ${(turn % real.length) + 1}/${real.length}` : ''})</span>
        ) : voice === 'missing' ? (
          <span className="text-xs opacity-60"> (no audio)</span>
        ) : null}
      </Button>
      {playing && (
        <span className="text-xs text-washi-400">
          <span lang="ja" className="text-washi-200">{playing.text.replace(/\n/g, ' ')}</span>
          {' · '}{playing.title} {formatTimestamp(playing.start_ms)}
          {playing.translation && <span className="block text-washi-500">“{playing.translation}”</span>}
        </span>
      )}
      {help && <AudioMissingNote word={!!vocabId} />}
    </span>
  );
}

function AudioMissingNote({ word }: { word: boolean }) {
  return (
    <p role="status" className="max-w-md text-xs leading-relaxed text-kohaku-300">
      {word
        ? "This word isn't in any of your episodes with lesson audio yet, and this device has no Japanese voice. "
        : 'This sentence was written for SHIZEN, so there is no real recording of it, and this device has no Japanese voice. '}
      {voiceHelp()}
    </p>
  );
}

export function VoiceMissingNote() {
  return (
    <p role="status" className="max-w-md text-xs leading-relaxed text-kohaku-300">
      Audio needs a Japanese voice on this device, or a real clip from your episodes. {voiceHelp()}
    </p>
  );
}
