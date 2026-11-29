/**
 * Vocabulary coverage ESTIMATES for a piece of media.
 *
 * Everything here is a heuristic over lexicon-linked tokens. It is never a
 * measure of comprehension: grammar, speed, accent, context and unlinked words
 * all matter and are only roughly approximated. The UI must say so.
 */
import type { MediaStats, SentenceToken } from '../types';
import { isWordToken } from './link';
import { dialogueText, hasWordChars } from './normalize';
import type { TokenizedSegment } from './types';

/**
 * Common particles / copulas that the lexicon may not contain. When such a
 * token is NOT linked it is left out of the coverage denominator instead of
 * counting as an unknown word. Linked tokens are always counted.
 */
export const FUNCTION_WORDS: ReadonlySet<string> = new Set([
  'は', 'が', 'を', 'に', 'で', 'と', 'も', 'の', 'へ', 'や', 'か', 'ね', 'よ', 'な', 'ぞ', 'ぜ', 'さ', 'わ', 'ば',
  'から', 'まで', 'より', 'って', 'けど', 'けれど', 'でも', 'ので', 'のに', 'です', 'でした', 'ます', 'だ', 'だった',
  'じゃ', 'じゃない', 'ん', 'よね', 'かな', 'だよ', 'だね', 'ですか', 'でしょう', 'だろう',
]);

export type TokenRole = 'known' | 'unknown' | 'function' | 'ignore';

/** Is this segment spoken dialogue (not only ［拍手］, ♪ lyrics, (笑) …)? */
export function isDialogueSegment(seg: Pick<TokenizedSegment, 'text'>): boolean {
  return hasWordChars(dialogueText(seg.text));
}

export function tokenRole(token: SentenceToken, known: ReadonlySet<string>): TokenRole {
  if (!isWordToken(token)) return 'ignore';
  if (token.vocabId) return known.has(token.vocabId) ? 'known' : 'unknown';
  return FUNCTION_WORDS.has(token.surface) ? 'function' : 'unknown';
}

function dialogueTokens(segments: readonly TokenizedSegment[]): SentenceToken[] {
  return segments.filter(isDialogueSegment).flatMap((s) => s.tokens ?? []);
}

export interface CoverageBreakdown {
  /** Word tokens counted (known + unknown). */
  counted: number;
  known: number;
  unknown: number;
  /** Unknown tokens that did not link to any lexicon entry. */
  unlinked: number;
  /** known / counted, 0 when nothing is counted. ESTIMATE. */
  coverage: number;
}

export function coverageBreakdown(segments: readonly TokenizedSegment[], known: ReadonlySet<string>): CoverageBreakdown {
  let k = 0, u = 0, unlinked = 0;
  for (const t of dialogueTokens(segments)) {
    const role = tokenRole(t, known);
    if (role === 'known') k++;
    else if (role === 'unknown') { u++; if (!t.vocabId) unlinked++; }
  }
  const counted = k + u;
  return { counted, known: k, unknown: u, unlinked, coverage: counted ? k / counted : 0 };
}

/** Estimated share of word tokens (by occurrence) covered by known vocabulary, 0-1. */
export function estimatedCoverage(segments: readonly TokenizedSegment[], known: ReadonlySet<string>): number {
  return coverageBreakdown(segments, known).coverage;
}

/**
 * Distinct vocabulary: linked vocab ids plus distinct unlinked word surfaces
 * (excluding function words). Unlinked surfaces are a rough stand-in for
 * words the lexicon does not know yet, and inflected unlinked forms count separately.
 */
export function uniqueVocab(segments: readonly TokenizedSegment[]): { linked: Set<string>; unlinked: Set<string>; total: number } {
  const linked = new Set<string>();
  const unlinked = new Set<string>();
  for (const t of dialogueTokens(segments)) {
    if (!isWordToken(t)) continue;
    if (t.vocabId) linked.add(t.vocabId);
    else if (!FUNCTION_WORDS.has(t.surface)) unlinked.add(t.surface);
  }
  return { linked, unlinked, total: linked.size + unlinked.size };
}

/** Linked but not-yet-known vocab ids, most frequent in this media first (ties: first appearance). */
export function newVocabCandidates(segments: readonly TokenizedSegment[], known: ReadonlySet<string>, limit = 20): string[] {
  const counts = new Map<string, number>();
  for (const t of dialogueTokens(segments)) {
    if (t.vocabId && !known.has(t.vocabId)) counts.set(t.vocabId, (counts.get(t.vocabId) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([id]) => id);
}

/** Japanese characters per second of dialogue (null without timings). */
export function speechRate(segments: readonly TokenizedSegment[]): number | null {
  let chars = 0, ms = 0;
  for (const s of segments) {
    if (s.start_ms === null || s.end_ms === null || s.end_ms <= s.start_ms || !isDialogueSegment(s)) continue;
    chars += dialogueText(s.text).replace(/[^\p{L}\p{N}]/gu, '').length;
    ms += s.end_ms - s.start_ms;
  }
  return ms > 0 ? chars / (ms / 1000) : null;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/**
 * Difficulty heuristic, 0 (easy) – 1 (hard):
 *   0.6 × (1 − coverage) + 0.2 × unlinked share + 0.2 × speed
 * where speed maps 4 → 0 and 12 characters/second → 1. Without timings the
 * speed term is dropped and the rest renormalised. Tunable, not validated.
 */
export function difficulty(segments: readonly TokenizedSegment[], known: ReadonlySet<string>): number {
  const b = coverageBreakdown(segments, known);
  if (b.counted === 0) return 0;
  const unlinkedShare = b.unlinked / b.counted;
  const rate = speechRate(segments);
  const base = 0.6 * (1 - b.coverage) + 0.2 * unlinkedShare;
  if (rate === null) return clamp01(base / 0.8);
  return clamp01(base + 0.2 * clamp01((rate - 4) / 8));
}

/** Build the MediaStats stored on a MediaRow. All figures are estimates. */
export function computeMediaStats(
  segments: readonly TokenizedSegment[],
  known: ReadonlySet<string>,
  now: Date = new Date(),
): MediaStats {
  return {
    segmentCount: segments.length,
    uniqueVocab: uniqueVocab(segments).total,
    estimatedCoverage: estimatedCoverage(segments, known),
    newVocabCandidates: newVocabCandidates(segments, known),
    difficulty: difficulty(segments, known),
    computedAt: now.toISOString(),
  };
}
