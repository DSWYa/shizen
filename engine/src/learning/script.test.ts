import { describe, expect, it } from 'vitest';
import { learnerText, readingRecalls, tokenPiece, wordPiece } from './script';

const row = (item_id: string, skill: string, successful_recalls: number, deleted_at: string | null = null) =>
  ({ item_id, skill, successful_recalls, deleted_at }) as Parameters<typeof readingRecalls>[0][number];

const tokens = [
  { surface: 'ちょっと', reading: 'ちょっと', vocabId: 'v:chotto' },
  { surface: '待っ', reading: 'まっ', vocabId: 'v:matsu' },
  { surface: 'て', reading: 'て' },
  { surface: 'ください', reading: 'ください', vocabId: 'v:kudasai' },
  { surface: '。' },
];

describe('kana first', () => {
  it('counts only reading recalls of vocabulary', () => {
    const m = readingRecalls([row('v:matsu', 'reading', 4), row('v:matsu', 'recall', 9), row('v:x', 'reading', 9, '2026-01-01'), row('g:te', 'reading', 9)]);
    expect([...m]).toEqual([['v:matsu', 4]]);
  });

  it('writes words in kana until they are read well, then brings in the kanji', () => {
    expect(learnerText(tokens, new Map())).toBe('ちょっとまってください。');
    expect(tokenPiece(tokens[1]!, new Map([['v:matsu', 3]]))).toEqual({ text: 'まっ', ruby: '待っ', kana: true });
    expect(tokenPiece(tokens[1]!, new Map([['v:matsu', 5]]))).toEqual({ text: '待っ', ruby: 'まっ', kana: false });
    expect(learnerText(tokens, new Map([['v:matsu', 8]]))).toBe('ちょっと待ってください。');
  });

  it('keeps media words outside the course in kana, and words without kanji as written', () => {
    expect(tokenPiece({ surface: '駅', reading: 'えき' }, new Map())).toEqual({ text: 'えき', kana: true });
    expect(tokenPiece({ surface: 'ペンギン', reading: 'ぺんぎん' }, new Map())).toEqual({ text: 'ペンギン', kana: false });
    expect(tokenPiece({ surface: '駅' }, new Map())).toEqual({ text: '駅', kana: false }); // no reading known: can't convert
  });

  it('writes dictionary forms the same way', () => {
    expect(wordPiece({ id: 'v:watashi', written: '私', reading: 'わたし' }, new Map()).text).toBe('わたし');
    expect(wordPiece({ id: 'v:watashi', written: '私', reading: 'わたし' }, new Map([['v:watashi', 8]])).text).toBe('私');
  });
});
