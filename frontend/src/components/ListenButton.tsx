import { useState } from 'react';
import { useJapaneseVoice } from '../hooks/use-japanese-voice';
import { speakJapanese, voiceHelp } from '../services/speech';
import { Button } from './Button';

/**
 * Plays Japanese with the device's Japanese voice. Without one it doesn't fail
 * silently: the button explains how to add a voice.
 */
export function ListenButton({ text, label = 'Listen' }: { text: string; label?: string }) {
  const voice = useJapaneseVoice();
  const [help, setHelp] = useState(false);
  if (voice === 'unsupported') return null;
  const missing = voice === 'missing';
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        variant="secondary"
        size="sm"
        aria-label={`${label}: ${text}`}
        onClick={() => {
          if (speakJapanese(text) !== 'spoken') setHelp(true);
        }}
      >
        <span aria-hidden="true">▶</span> {label}
        {missing && <span className="text-xs opacity-60"> (no voice)</span>}
      </Button>
      {help && <VoiceMissingNote />}
    </span>
  );
}

export function VoiceMissingNote() {
  return (
    <p role="status" className="max-w-md text-xs leading-relaxed text-kohaku-300">
      Audio needs a Japanese voice on this device. {voiceHelp()}
    </p>
  );
}
