import type { DailyMode } from '@shizen/engine';

export interface DailyModeInfo {
  mode: DailyMode;
  label: string;
  minutes: number;
  kanji: string;
  summary: string;
}

/** The three daily lesson sizes from the product brief. Minutes are approximate. */
export const DAILY_MODES: DailyModeInfo[] = [
  { mode: 'low_energy', label: 'Low energy', minutes: 2, kanji: '軽', summary: 'One small listening or vocab bit and a couple of recall questions.' },
  { mode: 'normal', label: 'Normal', minutes: 7, kanji: '常', summary: 'A real piece of Japanese, a short explanation, questions and one thing to produce.' },
  { mode: 'deep_dive', label: 'Deep dive', minutes: 20, kanji: '深', summary: 'Longer media, grammar, more listening, and writing or speaking.' },
];

export const learnHref = (mode: DailyMode) => `/learn?mode=${mode}`;
