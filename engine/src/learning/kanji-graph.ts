/**
 * Kanji relationship graph, built automatically from vocabulary.
 *
 * Kanji are taught through words, and every word's reading is learned
 * independently: knowing 学生 (がくせい) says nothing about 生まれる (うまれる).
 * The graph records which words share a kanji, and — best effort — how the
 * kanji is read inside each word, so the UI can point out "生 is read せい here
 * but う in 生まれる". It never transfers reading knowledge between words.
 */
import { toHiragana } from 'wanakana';
import type { KanjiInfo, ReviewScheduleRow, VocabularyItem } from '../types';
import { isKanjiChar } from '../content-index';

export interface KanjiEdge {
  kanjiId: string;
  vocabId: string;
  /** How this kanji is read inside this word, or null if it could not be aligned (e.g. 一人 = ひとり). */
  reading: string | null;
}

export interface KanjiGraph {
  /** kanji id -> vocab ids containing it (content order). */
  kanjiToVocab: ReadonlyMap<string, readonly string[]>;
  /** vocab id -> kanji ids in it. */
  vocabToKanji: ReadonlyMap<string, readonly string[]>;
  edges: readonly KanjiEdge[];
}

export interface ReadingSegment {
  text: string;
  reading: string;
  kanji: boolean;
}

const VOICED: Record<string, string> = {
  か: 'が', き: 'ぎ', く: 'ぐ', け: 'げ', こ: 'ご', さ: 'ざ', し: 'じ', す: 'ず', せ: 'ぜ', そ: 'ぞ',
  た: 'だ', ち: 'ぢ', つ: 'づ', て: 'で', と: 'ど', は: 'ば', ひ: 'び', ふ: 'ぶ', へ: 'べ', ほ: 'ぼ',
};
const SEMI: Record<string, string> = { は: 'ぱ', ひ: 'ぴ', ふ: 'ぷ', へ: 'ぺ', ほ: 'ぽ' };

/** Candidate readings for one kanji inside a compound: on, kun stem, rendaku and gemination variants. */
export function readingCandidates(info: KanjiInfo | undefined): string[] {
  if (!info) return [];
  const base = [
    ...info.onyomi.map((r) => toHiragana(r)),
    ...info.kunyomi.map((r) => r.split('.')[0]!.replace(/-/g, '')),
  ].filter(Boolean);
  const out = new Set<string>();
  for (const r of base) {
    out.add(r);
    const first = r[0]!;
    if (VOICED[first]) out.add(VOICED[first] + r.slice(1));
    if (SEMI[first]) out.add(SEMI[first] + r.slice(1));
    const last = r[r.length - 1]!;
    if (r.length > 1 && 'くつちき'.includes(last)) out.add(r.slice(0, -1) + 'っ');
  }
  // Longest first so greedy alignment tries the most specific match first.
  return [...out].sort((a, b) => b.length - a.length);
}

/**
 * Split a word's reading across its characters. Kana in `written` must match
 * the reading; each kanji takes one of its candidate readings; 々 repeats the
 * previous kanji. Returns null when no alignment exists (jukujikun like 一人,
 * or readings missing from kanji data).
 */
export function alignReading(written: string, reading: string, kanjiByChar: ReadonlyMap<string, KanjiInfo>): ReadingSegment[] | null {
  const chars = [...written];
  const target = toHiragana(reading, { convertLongVowelMark: false } as never);
  const memo = new Map<string, ReadingSegment[] | null>();
  const go = (i: number, j: number): ReadingSegment[] | null => {
    if (i === chars.length) return j === target.length ? [] : null;
    const key = `${i},${j}`;
    if (memo.has(key)) return memo.get(key)!;
    const c = chars[i]!;
    let result: ReadingSegment[] | null = null;
    if (isKanjiChar(c) || c === '々') {
      const src = c === '々' ? chars[i - 1] : c;
      for (const cand of readingCandidates(src ? kanjiByChar.get(src) : undefined)) {
        if (target.startsWith(cand, j)) {
          const rest = go(i + 1, j + cand.length);
          if (rest) {
            result = [{ text: c, reading: cand, kanji: true }, ...rest];
            break;
          }
        }
      }
    } else {
      const k = toHiragana(c);
      if (target.startsWith(k, j)) {
        const rest = go(i + 1, j + k.length);
        if (rest) result = [{ text: c, reading: k, kanji: false }, ...rest];
      }
    }
    memo.set(key, result);
    return result;
  };
  return go(0, 0);
}

export function buildKanjiGraph(vocabulary: readonly VocabularyItem[], kanji: readonly KanjiInfo[] = []): KanjiGraph {
  const kanjiByChar = new Map(kanji.map((k) => [k.char, k]));
  const kanjiToVocab = new Map<string, string[]>();
  const vocabToKanji = new Map<string, string[]>();
  const edges: KanjiEdge[] = [];
  for (const v of vocabulary) {
    vocabToKanji.set(v.id, [...v.kanji]);
    const segments = v.kanji.length ? alignReading(v.written, v.reading, kanjiByChar) : null;
    for (const kid of v.kanji) {
      const list = kanjiToVocab.get(kid) ?? [];
      list.push(v.id);
      kanjiToVocab.set(kid, list);
      const char = kid.slice(2);
      const seg = segments?.find((s) => s.kanji && s.text === char);
      edges.push({ kanjiId: kid, vocabId: v.id, reading: seg ? seg.reading : null });
    }
  }
  return { kanjiToVocab, vocabToKanji, edges };
}

/** Other words sharing at least one kanji with this word, most shared first. */
export function relatedVocab(graph: KanjiGraph, vocabId: string): { vocabId: string; sharedKanji: string[] }[] {
  const shared = new Map<string, string[]>();
  for (const k of graph.vocabToKanji.get(vocabId) ?? []) {
    for (const other of graph.kanjiToVocab.get(k) ?? []) {
      if (other === vocabId) continue;
      shared.set(other, [...(shared.get(other) ?? []), k]);
    }
  }
  return [...shared.entries()]
    .map(([id, ks]) => ({ vocabId: id, sharedKanji: ks }))
    .sort((a, b) => b.sharedKanji.length - a.sharedKanji.length);
}

/** Distinct readings of a kanji across words, e.g. 一: いち (一番), ひと (一つ). */
export function kanjiReadingsAcrossWords(graph: KanjiGraph, kanjiId: string): { reading: string | null; vocabIds: string[] }[] {
  const by = new Map<string | null, string[]>();
  for (const e of graph.edges) {
    if (e.kanjiId !== kanjiId) continue;
    by.set(e.reading, [...(by.get(e.reading) ?? []), e.vocabId]);
  }
  return [...by.entries()].map(([reading, vocabIds]) => ({ reading, vocabIds }));
}

/**
 * Per-word reading knowledge. A word's reading counts as known only from its
 * own (vocab, 'reading') review row — never inferred from other words that
 * share a kanji.
 */
export function isWordReadingKnown(vocabId: string, schedule: readonly ReviewScheduleRow[], minRecalls = 1): boolean {
  return schedule.some(
    (r) => !r.deleted_at && !r.suspended && r.item_id === vocabId && r.skill === 'reading' && r.successful_recalls >= minRecalls,
  );
}

/** Kanji recognition coverage: how many words with this kanji the learner can read. */
export function kanjiRecognition(graph: KanjiGraph, kanjiId: string, schedule: readonly ReviewScheduleRow[]): { known: string[]; total: number } {
  const words = graph.kanjiToVocab.get(kanjiId) ?? [];
  return { known: words.filter((w) => isWordReadingKnown(w, schedule)), total: words.length };
}
