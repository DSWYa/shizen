import type { MediaRow, MediaType } from '@shizen/engine';

export const MEDIA_TYPES: { value: MediaType; label: string }[] = [
  { value: 'anime', label: 'Anime' },
  { value: 'tv', label: 'TV' },
  { value: 'movie', label: 'Film' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'podcast', label: 'Podcast' },
  { value: 'manga', label: 'Manga' },
  { value: 'game', label: 'Game' },
  { value: 'book', label: 'Book' },
  { value: 'other', label: 'Other' },
];

export const STATUSES: { value: MediaRow['status']; label: string }[] = [
  { value: 'planned', label: 'Planned' },
  { value: 'in_progress', label: 'Watching' },
  { value: 'done', label: 'Finished' },
];

export const typeLabel = (t: MediaType) => MEDIA_TYPES.find((x) => x.value === t)?.label ?? t;
export const statusLabel = (s: MediaRow['status']) => STATUSES.find((x) => x.value === s)?.label ?? s;

export function transcriptLabel(f: MediaRow['transcript_format']): string {
  if (!f) return 'No transcript';
  if (f === 'whisper') return 'Machine transcript';
  return `${f.toUpperCase()} transcript`;
}

export type DifficultyBand = 'easy' | 'medium' | 'hard' | 'unrated';

export function difficultyBand(stats: MediaRow['stats']): DifficultyBand {
  if (!stats) return 'unrated';
  if (stats.difficulty < 0.4) return 'easy';
  if (stats.difficulty < 0.7) return 'medium';
  return 'hard';
}

export const DIFFICULTY_LABEL: Record<DifficultyBand, string> = {
  easy: 'Gentler', medium: 'Moderate', hard: 'Demanding', unrated: 'Not rated',
};

export const COVERAGE_CAPTION = 'estimated vocabulary coverage — not measured comprehension';

export const pct = (x: number) => `${Math.round(x * 100)}%`;
