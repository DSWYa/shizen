/**
 * Kana first: how each word should be written for this learner.
 *
 * A word with kanji is shown in kana until the learner has recalled it well in
 * reading reviews, then moves through the script stages (progression.ts):
 *   kana → kana with the kanji small above → kanji with furigana → kanji.
 * Words the learner has never reviewed (including words in their media that
 * aren't in the course) stay in kana. Words written without kanji are shown as
 * they are.
 */
import type { ReviewScheduleRow, ScriptStage, SentenceToken, VocabularyItem } from '../types';
import { scriptStage, type ScriptThresholds } from './progression';

const KANJI = /[㐀-䶿一-鿿豈-﫿々〆ヵヶ]/u;

/** vocab id → successful reading recalls. */
export type ReadingRecalls = ReadonlyMap<string, number>;

export function readingRecalls(
  rows: readonly Pick<ReviewScheduleRow, 'item_id' | 'skill' | 'successful_recalls' | 'deleted_at'>[],
): Map<string, number> {
  const map = new Map<string, number>();
  for (const r of rows) {
    if (r.deleted_at || r.skill !== 'reading' || !r.item_id.startsWith('v:')) continue;
    map.set(r.item_id, Math.max(map.get(r.item_id) ?? 0, r.successful_recalls));
  }
  return map;
}

export function wordStage(vocabId: string | undefined, recalls: ReadingRecalls, thresholds?: Partial<ScriptThresholds> | null): ScriptStage {
  return scriptStage(vocabId ? recalls.get(vocabId) ?? 0 : 0, thresholds);
}

/** What to print for one word: the main text and, optionally, a small ruby line above it. */
export interface ScriptPiece {
  text: string;
  ruby?: string;
  /** True when kanji were replaced by kana. */
  kana: boolean;
}

function piece(written: string, reading: string | undefined, stage: ScriptStage): ScriptPiece {
  if (!KANJI.test(written) || !reading || reading === written) return { text: written, kana: false };
  switch (stage) {
    case 'kana': return { text: reading, kana: true };
    case 'kana_kanji': return { text: reading, ruby: written, kana: true };
    case 'furigana': return { text: written, ruby: reading, kana: false };
    default: return { text: written, kana: false };
  }
}

export function tokenPiece(t: Pick<SentenceToken, 'surface' | 'reading' | 'vocabId'>, recalls: ReadingRecalls, thresholds?: Partial<ScriptThresholds> | null): ScriptPiece {
  return piece(t.surface, t.reading, wordStage(t.vocabId, recalls, thresholds));
}

export function wordPiece(item: Pick<VocabularyItem, 'id' | 'written' | 'reading'>, recalls: ReadingRecalls, thresholds?: Partial<ScriptThresholds> | null): ScriptPiece {
  return piece(item.written, item.reading, wordStage(item.id, recalls, thresholds));
}

/** The sentence as plain text for this learner (no ruby): kanji only for words they read well. */
export function learnerText(tokens: readonly Pick<SentenceToken, 'surface' | 'reading' | 'vocabId'>[], recalls: ReadingRecalls, thresholds?: Partial<ScriptThresholds> | null): string {
  return tokens.map((t) => tokenPiece(t, recalls, thresholds).text).join('');
}
