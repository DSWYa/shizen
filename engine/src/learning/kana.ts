/**
 * Kana handwriting practice (the learner reads kana but can't write some from memory).
 *
 * Handwriting is its own skill ('handwriting') with its own review_schedule rows,
 * separate from recognising the kana. Grading is self-assessed: automatic shape
 * scoring isn't reliable enough to trust (see docs), so the engine only decides
 * *what* to practise and how to store strokes compactly.
 */
import type { ContentIndex } from '../content-index';
import type { KanaInfo, ReviewScheduleRow, VocabularyItem } from '../types';

export type KanaScript = 'hiragana' | 'katakana' | 'both';

/** Single characters only (basic + dakuten/handakuten); combinations like きゃ are practised as their parts. */
export const isSingleKana = (k: KanaInfo) => [...k.char].length === 1;

export interface KanaTask {
  kanaId: string;
  reason: 'due' | 'weak' | 'flagged' | 'new' | 'contrast';
}

export interface KanaQueueInput {
  kana: readonly KanaInfo[];
  /** review_schedule rows with skill 'handwriting' (others are ignored). */
  rows: readonly ReviewScheduleRow[];
  now: Date | string;
  /** Session size, default 10. */
  size?: number;
  script?: KanaScript;
}

/**
 * Choose what to write this session, most useful first:
 *  1. due handwriting reviews (oldest due first)
 *  2. kana the learner flagged as hard (rows in state 'new')
 *  3. weak kana (lapsed before) that are not due yet, a couple at most
 *  4. new kana in the usual teaching order (あいうえお…), plain before dakuten
 * After a kana that has a confusable partner already in practice, the partner
 * is added once ("contrast") so similar shapes are told apart, e.g. ぬ / め,
 * unless that partner was already written in the last 12 hours.
 */
export function kanaPracticeQueue(input: KanaQueueInput): KanaTask[] {
  const size = Math.max(1, Math.floor(input.size ?? 10));
  const now = new Date(input.now).getTime();
  const script = input.script ?? 'hiragana';
  const pool = input.kana.filter((k) => isSingleKana(k) && (script === 'both' || k.script === script));
  const byChar = new Map(input.kana.map((k) => [k.char, k]));
  const rows = new Map(
    input.rows.filter((r) => r.skill === 'handwriting' && !r.deleted_at && !r.suspended).map((r) => [r.item_id, r]),
  );
  const inPool = new Set(pool.map((k) => k.id));

  const due: { id: string; at: number }[] = [];
  const flagged: string[] = [];
  const weak: { id: string; lapses: number }[] = [];
  for (const [id, r] of rows) {
    if (!inPool.has(id)) continue;
    if (r.memory.state === 'new') flagged.push(id);
    else if (Date.parse(r.memory.due) <= now) due.push({ id, at: Date.parse(r.memory.due) });
    else if (r.memory.lapses > 0) weak.push({ id, lapses: r.memory.lapses });
  }
  due.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
  weak.sort((a, b) => b.lapses - a.lapses || a.id.localeCompare(b.id));
  const order = new Map(pool.map((k, i) => [k.id, i]));
  flagged.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));

  const isDakuten = (k: KanaInfo) => /[゙゚゛゜]/.test(k.char.normalize('NFD'));
  const fresh = pool
    .filter((k) => !rows.has(k.id))
    .sort((a, b) => Number(isDakuten(a)) - Number(isDakuten(b)) || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
    .map((k) => k.id);

  const out: KanaTask[] = [];
  const taken = new Set<string>();
  const add = (id: string, reason: KanaTask['reason']) => {
    if (out.length >= size || taken.has(id)) return;
    taken.add(id);
    out.push({ kanaId: id, reason });
    // Contrast: a confusable partner the learner has already started.
    const k = input.kana.find((x) => x.id === id);
    for (const c of k?.confusables ?? []) {
      const partner = byChar.get(c);
      const pr = partner ? rows.get(partner.id) : undefined;
      const recent = pr?.memory.last_review ? now - Date.parse(pr.memory.last_review) < 12 * 3_600_000 : false;
      if (partner && pr && !recent && !taken.has(partner.id) && out.length < size) {
        taken.add(partner.id);
        out.push({ kanaId: partner.id, reason: 'contrast' });
        break;
      }
    }
  };
  for (const d of due) add(d.id, 'due');
  for (const f of flagged) add(f, 'flagged');
  for (const w of weak.slice(0, 2)) add(w.id, 'weak');
  // New kana: a few per session so it never turns into a wall of strangers.
  const newBudget = Math.max(0, Math.min(5, size - out.length));
  for (const id of fresh.slice(0, newBudget)) add(id, 'new');
  return out;
}

/** A real word that uses the kana, so the prompt has a familiar anchor ("ぬ as in いぬ"). */
export function kanaAnchorWord(content: ContentIndex, char: string): VocabularyItem | undefined {
  const candidates = [...content.vocab.values()].filter((v) => v.reading.includes(char) && [...v.reading].length <= 6);
  candidates.sort(
    (a, b) =>
      Number(!b.reading.startsWith(char)) - Number(!a.reading.startsWith(char)) ||
      b.priority.usefulness - a.priority.usefulness ||
      a.reading.length - b.reading.length,
  );
  return candidates[0];
}

export interface Point { x: number; y: number }

/**
 * Compact stroke storage for HandwritingAttemptRow.strokes: coordinates scaled
 * to 0-1000 integers, points closer than `minGap` dropped (endpoints kept), and
 * at most `maxPoints` in total. Small enough to sync; enough to redraw the shape.
 */
export function encodeStrokes(strokes: readonly (readonly Point[])[], width: number, height: number, minGap = 12, maxPoints = 600): number[][][] {
  if (width <= 0 || height <= 0) return [];
  const scale = (p: Point) => [Math.round((p.x / width) * 1000), Math.round((p.y / height) * 1000)];
  const out: number[][][] = [];
  let total = 0;
  for (const stroke of strokes) {
    if (stroke.length === 0) continue;
    const pts: number[][] = [];
    for (let i = 0; i < stroke.length; i++) {
      const p = scale(stroke[i]!);
      const last = pts.at(-1);
      const isEnd = i === stroke.length - 1;
      if (!last || isEnd || Math.hypot(p[0]! - last[0]!, p[1]! - last[1]!) >= minGap) {
        if (isEnd && last && last[0] === p[0] && last[1] === p[1] && pts.length > 1) continue;
        pts.push(p);
      }
    }
    if (total + pts.length > maxPoints) break;
    total += pts.length;
    out.push(pts);
  }
  return out;
}
