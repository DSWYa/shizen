import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getVoiceStatus, resetSpeechForTests, speakJapanese } from './speech';

class FakeUtterance { lang = ''; voice: unknown = null; rate = 1; text: string; constructor(text: string) { this.text = text; } }

function installSpeech(voices: { lang: string; name: string; localService: boolean }[]) {
  const speak = vi.fn();
  Object.assign(window, {
    speechSynthesis: { getVoices: () => voices, speak, cancel: vi.fn(), addEventListener: vi.fn() },
    SpeechSynthesisUtterance: FakeUtterance,
  });
  (globalThis as Record<string, unknown>).SpeechSynthesisUtterance = FakeUtterance;
  return speak;
}

describe('speech', () => {
  beforeEach(() => { vi.useFakeTimers(); resetSpeechForTests(); });
  afterEach(() => {
    vi.useRealTimers();
    delete (window as unknown as Record<string, unknown>).speechSynthesis;
    delete (globalThis as Record<string, unknown>).SpeechSynthesisUtterance;
    resetSpeechForTests();
  });

  it('never reads Japanese with an English voice: reports the missing voice instead', () => {
    const speak = installSpeech([{ lang: 'en-US', name: 'David', localService: true }]);
    expect(getVoiceStatus()).toBe('loading');
    vi.advanceTimersByTime(2000);
    expect(getVoiceStatus()).toBe('missing');
    expect(speakJapanese('さん')).toBe('no-voice');
    expect(speak).not.toHaveBeenCalled();
  });

  it('speaks with a Japanese voice when one exists', () => {
    const speak = installSpeech([{ lang: 'en-US', name: 'David', localService: true }, { lang: 'ja-JP', name: 'Haruka', localService: true }]);
    expect(getVoiceStatus()).toBe('available');
    expect(speakJapanese('さん')).toBe('spoken');
    expect(speak.mock.calls[0]![0]).toMatchObject({ text: 'さん', lang: 'ja-JP', voice: { name: 'Haruka' } });
  });
});
