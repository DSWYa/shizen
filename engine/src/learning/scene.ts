/**
 * Scene lessons: one real line (or, without media, one example sentence) is the
 * centre of the lesson. See docs/research/LEARNING_RESEARCH.md for why:
 *
 *  1. listen cold, then with Japanese text, then the meaning;
 *  2. a breakdown of every word and grammar point in it (new ones in depth);
 *  3. ear training: other real lines with the same words, listen first, then check;
 *  4. fill the gap in another real line, then make a sentence of your own;
 *  5. hear the scene once more at full speed.
 *
 * Pure: the caller supplies the learner's media lines.
 */
import type { ContentIndex } from '../content-index';
import type { SentenceToken, VocabularyItem } from '../types';
import { isDialogueSegment, tokenRole } from '../media/coverage';
import type { TokenizedSegment } from '../media/types';
import { functionWord, type FunctionWord } from './function-words';

/** A media line as scene lessons see it. */
export type SceneSegment = TokenizedSegment & { translation?: string | null; speaker?: string | null };

export interface SceneMediaSource {
  mediaId: string;
  segments: readonly SceneSegment[];
  /** True when this device can play the line's audio (lesson audio or the media server). */
  playable?: boolean;
}

/** A line for ear training or a gap-fill: real, from the learner's media. */
export interface SceneLine {
  mediaId: string;
  idx: number;
  start_ms: number;
  end_ms: number;
  text: string;
  translation: string | null;
  tokens: SentenceToken[];
  /** The lesson items heard in it. */
  targetIds: string[];
  /** Words in it the learner doesn't know yet, besides the targets. */
  otherUnknown: number;
  playable: boolean;
}

// ---------------------------------------------------------------------------
// Breakdown
// ---------------------------------------------------------------------------

export type BreakdownRow =
  | { kind: 'vocab'; surface: string; reading?: string; item: VocabularyItem; isNew: boolean; known: boolean }
  | { kind: 'grammar-word'; surface: string; reading?: string; fw: FunctionWord }
  | { kind: 'gloss'; surface: string; reading?: string; gloss: NonNullable<SentenceToken['gloss']> }
  | { kind: 'other'; surface: string; reading?: string };

const WORDY = /[\p{L}\p{N}]/u;
const KANJI = /[㐀-鿿々]/u;

/**
 * One row per word in the line (punctuation dropped). Course words come with
 * their curriculum entry; particles and endings with a short explanation; other
 * media words with their dictionary meaning when the media tool added one.
 */
export function breakdownRows(
  tokens: readonly SentenceToken[],
  content: ContentIndex,
  known: ReadonlySet<string>,
  newIds: ReadonlySet<string>,
): BreakdownRow[] {
  const rows: BreakdownRow[] = [];
  for (const t of tokens) {
    if (!WORDY.test(t.surface)) continue;
    // Readings only help over kanji (ペンギン doesn't need ぺんぎん).
    const base = { surface: t.surface, ...(t.reading && t.reading !== t.surface && KANJI.test(t.surface) ? { reading: t.reading } : {}) };
    const item = t.vocabId ? content.vocab.get(t.vocabId) : undefined;
    if (item) {
      rows.push({ kind: 'vocab', ...base, item, isNew: newIds.has(item.id), known: known.has(item.id) });
      continue;
    }
    const fw = functionWord(t.surface);
    if (fw && !t.gloss) rows.push({ kind: 'grammar-word', ...base, fw });
    else if (t.gloss) rows.push({ kind: 'gloss', ...base, gloss: t.gloss });
    else if (fw) rows.push({ kind: 'grammar-word', ...base, fw });
    else rows.push({ kind: 'other', ...base });
  }
  return rows;
}

/** Curriculum grammar points visible in a line: authored links first, then particles/endings that point to one. */
export function grammarInLine(tokens: readonly SentenceToken[], content: ContentIndex): string[] {
  const ids: string[] = [];
  for (const t of tokens) {
    for (const g of t.grammarIds ?? []) if (!ids.includes(g)) ids.push(g);
    const fw = !t.vocabId ? functionWord(t.surface) : null;
    if (fw?.grammarId && content.grammar.has(fw.grammarId) && !ids.includes(fw.grammarId)) ids.push(fw.grammarId);
  }
  return ids;
}

// ---------------------------------------------------------------------------
// Ear training
// ---------------------------------------------------------------------------

function countOtherUnknown(tokens: readonly SentenceToken[], known: ReadonlySet<string>, targets: ReadonlySet<string>): number {
  const seen = new Set<string>();
  for (const t of tokens) {
    if (t.vocabId && targets.has(t.vocabId)) continue;
    if (tokenRole(t, known) === 'unknown') seen.add(t.vocabId ?? t.surface);
  }
  return seen.size;
}

/** Characters per second of speech: a rough measure of how fast a line goes by. */
const speed = (l: Pick<SceneLine, 'text' | 'start_ms' | 'end_ms'>) =>
  l.text.replace(/\s/g, '').length / Math.max(0.5, (l.end_ms - l.start_ms) / 1000);

/**
 * Real lines that contain the lesson's words, for listening practice.
 *
 * - Only single dialogue lines of 0.7–7 s, not the anchor itself.
 * - Playable lines first (the point is to hear them); text-only lines only fill gaps.
 * - Spread across targets, episodes and speakers (many voices).
 * - Ordered easy to hard: fewer other unknown words and slower speech first.
 */
export function pickEarLines(
  sources: readonly SceneMediaSource[],
  targetIds: readonly string[],
  known: ReadonlySet<string>,
  options: { exclude?: { mediaId: string; idxs: readonly number[] } | null; limit?: number; maxOtherUnknown?: number } = {},
): SceneLine[] {
  const { exclude = null, limit = 8, maxOtherUnknown = 5 } = options;
  const targets = new Set(targetIds);
  const pool: SceneLine[] = [];
  for (const src of sources) {
    for (const s of src.segments) {
      if (s.start_ms === null || s.end_ms === null || !s.tokens) continue;
      const dur = s.end_ms - s.start_ms;
      if (dur < 700 || dur > 7000 || !isDialogueSegment(s)) continue;
      if (exclude && exclude.mediaId === src.mediaId && exclude.idxs.includes(s.idx)) continue;
      const hit = [...new Set(s.tokens.map((t) => t.vocabId).filter((v): v is string => !!v && targets.has(v)))];
      if (hit.length === 0) continue;
      const otherUnknown = countOtherUnknown(s.tokens, known, targets);
      if (otherUnknown > maxOtherUnknown) continue;
      pool.push({
        mediaId: src.mediaId, idx: s.idx, start_ms: s.start_ms, end_ms: s.end_ms, text: s.text,
        translation: s.translation ?? null, tokens: s.tokens, targetIds: hit, otherUnknown, playable: !!src.playable,
      });
    }
  }
  // Best candidates first: playable, then easy, then not too short or long.
  // A line that is only the word itself ("はい") trains less than hearing it inside speech.
  const alone = (l: SceneLine) => (l.tokens.filter((t) => WORDY.test(t.surface)).length <= 1 ? 3 : 0);
  const quality = (l: SceneLine) => (l.playable ? 0 : 100) + l.otherUnknown * 2 + alone(l) + Math.abs((l.end_ms - l.start_ms) - 2500) / 1500;
  pool.sort((a, b) => quality(a) - quality(b) || a.mediaId.localeCompare(b.mediaId) || a.idx - b.idx);

  // Round-robin over targets; within a target prefer an episode (and speaker) not used yet.
  const chosen: SceneLine[] = [];
  const byTarget = new Map<string, SceneLine[]>(targetIds.map((id) => [id, pool.filter((l) => l.targetIds.includes(id))]));
  const usedText = new Set<string>();
  const mediaUse = new Map<string, number>();
  let progress = true;
  while (chosen.length < limit && progress) {
    progress = false;
    for (const id of targetIds) {
      if (chosen.length >= limit) break;
      const list = (byTarget.get(id) ?? []).filter((l) => !chosen.includes(l) && !usedText.has(l.text));
      if (list.length === 0) continue;
      const least = Math.min(...list.map((l) => mediaUse.get(l.mediaId) ?? 0));
      const pick = list.find((l) => (mediaUse.get(l.mediaId) ?? 0) === least) ?? list[0]!;
      chosen.push(pick);
      usedText.add(pick.text);
      mediaUse.set(pick.mediaId, (mediaUse.get(pick.mediaId) ?? 0) + 1);
      progress = true;
    }
  }
  return chosen.sort((a, b) => Number(b.playable) - Number(a.playable) || a.otherUnknown - b.otherUnknown || speed(a) - speed(b));
}

// ---------------------------------------------------------------------------
// Gap-fill
// ---------------------------------------------------------------------------

export interface ClozeOption {
  id: string;
  /** Dictionary form as the learner met it. */
  label: string;
  meaning: string;
}

export interface ClozeTask {
  targetId: string;
  /** The real line, with the target's tokens cut out. */
  before: string;
  gap: string;
  after: string;
  options: ClozeOption[];
  line: SceneLine;
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * "Which word fits?" on a real line the learner hasn't seen in this lesson.
 * Distractors are other lesson words, then known words of the same kind, so the
 * choice is about meaning and fit, not about which word looks unfamiliar.
 */
export function buildCloze(
  line: SceneLine,
  targetId: string,
  content: ContentIndex,
  pool: readonly string[],
  optionCount = 3,
): ClozeTask | null {
  const target = content.vocab.get(targetId);
  const i = line.tokens.findIndex((t) => t.vocabId === targetId);
  if (!target || i < 0) return null;
  const text = (ts: readonly SentenceToken[]) => ts.map((t) => t.surface).join('');
  const posKind = (v: VocabularyItem) => (v.pos ?? '').split('-')[0];
  const candidates = pool
    .filter((id, k, a) => id !== targetId && a.indexOf(id) === k)
    .map((id) => content.vocab.get(id))
    .filter((v): v is VocabularyItem => !!v && v.written !== target.written && !line.tokens.some((t) => t.vocabId === v.id));
  const same = candidates.filter((v) => posKind(v) === posKind(target));
  const rest = candidates.filter((v) => posKind(v) !== posKind(target));
  const distractors = [...same, ...rest].slice(0, optionCount - 1);
  if (distractors.length === 0) return null;
  const opts = [target, ...distractors].map((v) => ({ id: v.id, label: v.written, meaning: v.meanings[0] ?? '' }));
  // Stable shuffle so the right answer isn't always first.
  opts.sort((a, b) => hash(line.text + a.id) - hash(line.text + b.id));
  return {
    targetId,
    before: text(line.tokens.slice(0, i)),
    gap: line.tokens[i]!.surface,
    after: text(line.tokens.slice(i + 1)),
    options: opts,
    line,
  };
}
