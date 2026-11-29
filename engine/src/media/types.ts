/**
 * Media-module local types. Shared contracts (MediaRow, MediaSegmentRow,
 * MediaStats, SentenceToken) stay in ../types.ts; these are engine-internal
 * shapes used by the parsers, linker and selectors.
 */
import type { SentenceToken } from '../types';

export type SubtitleFormat = 'srt' | 'vtt' | 'ass' | 'txt';

/** One parsed cue/line, before it becomes a MediaSegmentRow. */
export interface ParsedSegment {
  idx: number;
  start_ms: number | null;
  end_ms: number | null;
  /** Cleaned display text: tags/ruby removed, speaker label removed, SFX brackets kept. */
  text: string;
  speaker: string | null;
  /** True when the line has no spoken dialogue (only ［拍手］, ♪, (笑) …). */
  nonDialogue: boolean;
}

export interface ParseResult {
  segments: ParsedSegment[];
  format: SubtitleFormat;
  /** Non-fatal problems (skipped malformed blocks etc.). */
  warnings: string[];
}

/**
 * A lexicon entry the linker can match against. Deliberately minimal so it
 * can be fed from content/vocabulary.json (VocabularyItem is a superset).
 */
export interface LexiconEntry {
  id: string;
  written: string;
  reading: string;
  alternates?: string[];
  /** e.g. "verb-ichidan", "verb-godan", "adj-i", "verb-suru", "noun". Drives inflection. */
  pos?: string;
  meanings?: string[];
}

/** A segment as the coverage/clip functions see it (MediaSegmentRow is a superset). */
export interface TokenizedSegment {
  idx: number;
  start_ms: number | null;
  end_ms: number | null;
  text: string;
  tokens: SentenceToken[] | null;
}
