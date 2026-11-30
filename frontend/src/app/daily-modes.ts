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
  { mode: 'low_energy', label: 'Low energy', minutes: 4, kanji: '軽', summary: 'One short scene, one new word, a few lines to listen to.' },
  { mode: 'normal', label: 'Normal', minutes: 12, kanji: '常', summary: 'A real scene broken down word by word, recall, ear training on the same words in other lines, and your own sentences.' },
  { mode: 'deep_dive', label: 'Deep dive', minutes: 20, kanji: '深', summary: 'The same with more new items, more lines to listen to, more gap-fills and reviews.' },
];

export const learnHref = (mode: DailyMode) => `/learn?mode=${mode}`;
