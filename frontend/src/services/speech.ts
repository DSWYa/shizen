/**
 * Japanese text-to-speech with the device's own voices.
 *
 * Browsers only speak Japanese when a Japanese voice exists: Windows needs one
 * installed (Settings → Time & language → Speech), and Chrome and Edge add
 * online voices of their own, while Opera and Firefox use only the system's.
 * Handing Japanese to an English voice plays silence or nonsense, so SHIZEN
 * speaks only with a Japanese voice and otherwise says what is missing.
 */

export type VoiceStatus = 'unsupported' | 'loading' | 'available' | 'missing';

/** How long to wait for the voice list before deciding there is no Japanese voice. */
const VOICE_WAIT_MS = 1500;

export function speechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function findJapaneseVoice(): SpeechSynthesisVoice | null {
  if (!speechSupported()) return null;
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith('ja'));
  // Prefer local voices (work offline), then any (e.g. Chrome's online Google voice).
  return voices.find((v) => v.localService) ?? voices[0] ?? null;
}

let status: VoiceStatus = 'loading';
let started = false;
const listeners = new Set<() => void>();

function update() {
  const next: VoiceStatus = !speechSupported() ? 'unsupported' : findJapaneseVoice() ? 'available' : status === 'loading' ? 'loading' : 'missing';
  if (next !== status) {
    status = next;
    for (const l of listeners) l();
  }
}

function start() {
  if (started) return;
  started = true;
  if (!speechSupported()) { status = 'unsupported'; return; }
  window.speechSynthesis.addEventListener?.('voiceschanged', update);
  update();
  // Voice lists load asynchronously; if nothing Japanese shows up, it isn't there.
  setTimeout(() => {
    if (status === 'loading') {
      status = findJapaneseVoice() ? 'available' : 'missing';
      for (const l of listeners) l();
    }
  }, VOICE_WAIT_MS);
}

/** Test hook: forget the detected status so the next call probes again. */
export function resetSpeechForTests(): void {
  status = 'loading';
  started = false;
  listeners.clear();
}

export function getVoiceStatus(): VoiceStatus {
  start();
  return status;
}

export function subscribeVoiceStatus(listener: () => void): () => void {
  start();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Speak Japanese with a Japanese voice. Never falls back to another language's voice. */
export function speakJapanese(text: string, rate = 0.9): 'spoken' | 'no-voice' | 'unsupported' {
  if (!speechSupported()) return 'unsupported';
  const voice = findJapaneseVoice();
  if (!voice) return 'no-voice';
  const u = new SpeechSynthesisUtterance(text);
  u.lang = voice.lang;
  u.voice = voice;
  u.rate = rate;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
  return 'spoken';
}

/** Where to get a Japanese voice on this device, in one or two sentences. */
export function voiceHelp(): string {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  if (/Windows/i.test(ua)) {
    return 'Windows has no Japanese voice installed. Add one in Settings → Time & language → Speech → Add voices → Japanese (日本語), then restart the browser. (Chrome and Edge also bring online Japanese voices of their own.)';
  }
  if (/Android/i.test(ua)) return 'Install Japanese for "Speech Services by Google" (Settings → Text-to-speech output), then reopen SHIZEN.';
  if (/iPhone|iPad|Mac OS/i.test(ua)) return 'Add a Japanese voice in Settings → Accessibility → Spoken Content → Voices → Japanese, then reopen SHIZEN.';
  return "This browser has no Japanese voice. Install a Japanese text-to-speech voice for your system, or use Chrome or Edge, which include one.";
}
