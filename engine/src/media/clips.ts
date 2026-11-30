/**
 * Pick short learning clips from a tokenised transcript.
 *
 * A good clip is 3–10 s of dialogue (not SFX/music), mostly known words, with
 * 1–3 unknown items to learn. Adjacent short cues are merged into one window
 * when the gap between them is small. Only timestamps are selected here; the
 * actual media cut happens on demand (scripts/media `clip`) or by seeking.
 */
import type { SentenceToken } from '../types';
import { isDialogueSegment, tokenRole } from './coverage';
import type { TokenizedSegment } from './types';

export interface ClipOptions {
  minMs: number;
  maxMs: number;
  minUnknown: number;
  maxUnknown: number;
  /** Minimum share of counted word tokens that are known. */
  minKnownRatio: number;
  /** Maximum silence between cues that may be merged. */
  mergeGapMs: number;
  limit: number;
}

export const DEFAULT_CLIP_OPTIONS: ClipOptions = {
  minMs: 3000,
  maxMs: 10000,
  minUnknown: 1,
  maxUnknown: 3,
  minKnownRatio: 0.6,
  mergeGapMs: 1000,
  limit: 10,
};

export interface ClipCandidate {
  /** idx values of the merged segments, in order. */
  segmentIdxs: number[];
  start_ms: number;
  end_ms: number;
  text: string;
  /** Distinct unknown items: vocab ids, or surfaces for unlinked words. */
  unknown: string[];
  knownRatio: number;
  score: number;
}

type Timed = TokenizedSegment & { start_ms: number; end_ms: number };

function windowStats(window: Timed[], known: ReadonlySet<string>) {
  let k = 0, counted = 0;
  const unknown = new Set<string>();
  for (const t of window.flatMap((s) => s.tokens ?? []) as SentenceToken[]) {
    const role = tokenRole(t, known);
    if (role === 'known') { k++; counted++; }
    else if (role === 'unknown') { counted++; unknown.add(t.vocabId ?? t.surface); }
  }
  return { knownRatio: counted ? k / counted : 0, unknown: [...unknown], counted };
}

/** Score in 0..1: favours 1–2 unknowns, high known ratio and ~4–7 s length. */
function scoreClip(durationMs: number, knownRatio: number, unknownCount: number): number {
  const unknownScore = unknownCount === 1 || unknownCount === 2 ? 1 : 0.6;
  const s = durationMs / 1000;
  const lengthScore = s >= 4 && s <= 7 ? 1 : 0.75;
  return 0.5 * knownRatio + 0.3 * unknownScore + 0.2 * lengthScore;
}

export function selectClips(
  segments: readonly TokenizedSegment[],
  known: ReadonlySet<string>,
  options: Partial<ClipOptions> = {},
): ClipCandidate[] {
  const o = { ...DEFAULT_CLIP_OPTIONS, ...options };
  const timed = segments
    .filter((s): s is Timed => s.start_ms !== null && s.end_ms !== null && s.end_ms > s.start_ms)
    .filter((s) => isDialogueSegment(s) && s.tokens !== null)
    .sort((a, b) => a.start_ms - b.start_ms || a.idx - b.idx);

  const candidates: ClipCandidate[] = [];
  for (let i = 0; i < timed.length; i++) {
    const window: Timed[] = [timed[i]!];
    let end = timed[i]!.end_ms;
    // Merge following cues while the window is shorter than minMs.
    for (let j = i + 1; j < timed.length && end - timed[i]!.start_ms < o.minMs; j++) {
      const next = timed[j]!;
      if (next.start_ms - end > o.mergeGapMs) break;
      if (Math.max(end, next.end_ms) - timed[i]!.start_ms > o.maxMs) break;
      window.push(next);
      end = Math.max(end, next.end_ms);
    }
    const start = timed[i]!.start_ms;
    const duration = end - start;
    if (duration < o.minMs || duration > o.maxMs) continue;
    const st = windowStats(window, known);
    if (st.counted === 0 || st.unknown.length < o.minUnknown || st.unknown.length > o.maxUnknown) continue;
    if (st.knownRatio < o.minKnownRatio) continue;
    candidates.push({
      segmentIdxs: window.map((s) => s.idx),
      start_ms: start,
      end_ms: end,
      text: window.map((s) => s.text).join('\n'),
      unknown: st.unknown,
      knownRatio: st.knownRatio,
      score: scoreClip(duration, st.knownRatio, st.unknown.length),
    });
  }

  // Greedy: best first, no overlapping time ranges.
  candidates.sort((a, b) => b.score - a.score || a.start_ms - b.start_ms);
  const chosen: ClipCandidate[] = [];
  for (const c of candidates) {
    if (chosen.length >= o.limit) break;
    if (chosen.some((x) => c.start_ms < x.end_ms && x.start_ms < c.end_ms)) continue;
    chosen.push(c);
  }
  return chosen;
}

export interface WordLine {
  mediaId: string;
  idx: number;
  start_ms: number;
  end_ms: number;
  text: string;
  translation: string | null;
}

/**
 * Real lines in which a word is said, best first, for "Listen" on a word:
 * dialogue lines 0.7–7 s long that contain the word, preferring short lines
 * (the word is easy to pick out) of about 1.5–3.5 s, and the word's
 * dictionary-like spelling over an inflected one. At most `limit` lines,
 * spread across media.
 */
export function findWordLines(
  sources: readonly { mediaId: string; segments: readonly (TokenizedSegment & { translation?: string | null })[] }[],
  vocabId: string,
  limit = 5,
): WordLine[] {
  const scored: (WordLine & { score: number })[] = [];
  for (const src of sources) {
    for (const s of src.segments) {
      if (s.start_ms === null || s.end_ms === null || !s.tokens) continue;
      const dur = s.end_ms - s.start_ms;
      if (dur < 700 || dur > 7000 || !isDialogueSegment(s)) continue;
      const hit = s.tokens.find((t) => t.vocabId === vocabId);
      if (!hit) continue;
      const words = s.tokens.filter((t) => /[\p{L}\p{N}]/u.test(t.surface)).length;
      let score = 10 - Math.abs(dur - 2500) / 600 - Math.max(0, words - 4) * 0.6;
      if (s.text.includes('\n')) score -= 1;
      scored.push({ mediaId: src.mediaId, idx: s.idx, start_ms: s.start_ms, end_ms: s.end_ms, text: s.text, translation: s.translation ?? null, score });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  // Spread across media: take round-robin by source order of best scores.
  const out: WordLine[] = [];
  const used = new Map<string, number>();
  for (const pass of [1, Infinity]) {
    for (const l of scored) {
      if (out.length >= limit) break;
      if (out.some((o) => o.mediaId === l.mediaId && o.idx === l.idx)) continue;
      if ((used.get(l.mediaId) ?? 0) >= pass) continue;
      used.set(l.mediaId, (used.get(l.mediaId) ?? 0) + 1);
      const { score: _score, ...line } = l;
      out.push(line);
    }
  }
  return out;
}
