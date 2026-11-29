/**
 * Browser speech recognition (Web Speech API), Japanese.
 *
 * Availability varies: Chrome and Edge (desktop and Android) and Safari support
 * it; Firefox does not. Recognition may send audio to the browser vendor's
 * service. It transcribes words; it does NOT judge pronunciation, and SHIZEN
 * says so in the UI.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

interface RecognitionAlternative { transcript: string; confidence: number }
interface RecognitionResult { isFinal: boolean; length: number; [i: number]: RecognitionAlternative }
interface RecognitionEvent { resultIndex: number; results: { length: number; [i: number]: RecognitionResult } }
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const canRecognizeSpeech = () => recognitionCtor() !== null;

const ERRORS: Record<string, string> = {
  'not-allowed': 'Microphone permission was blocked. You can allow it in your browser settings, or type instead.',
  'service-not-allowed': 'Speech recognition is turned off in this browser. Type instead.',
  'no-speech': "Didn't hear anything. Try again a little closer to the mic.",
  'audio-capture': 'No microphone was found.',
  network: "Speech recognition needs a connection in this browser and couldn't reach its service.",
};

export function useSpeechInput(onFinal: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);
  const finalCb = useRef(onFinal);
  useEffect(() => { finalCb.current = onFinal; }, [onFinal]);
  useEffect(() => () => rec.current?.abort(), []);

  const start = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    rec.current?.abort();
    const r = new Ctor();
    r.lang = 'ja-JP';
    r.interimResults = true;
    r.continuous = false;
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      let text = '';
      let final = false;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]!;
        text += res[0]?.transcript ?? '';
        final ||= res.isFinal;
      }
      if (final) { setInterim(''); finalCb.current(text.trim()); } else setInterim(text);
    };
    r.onerror = (e) => setError(ERRORS[e.error] ?? `Speech recognition stopped (${e.error}).`);
    r.onend = () => { setListening(false); setInterim(''); };
    rec.current = r;
    setError(null);
    setListening(true);
    try { r.start(); } catch { setListening(false); setError("Couldn't start the microphone."); }
  }, []);

  const stop = useCallback(() => rec.current?.stop(), []);
  return { supported: canRecognizeSpeech(), listening, interim, error, start, stop };
}
