import { describe, expect, it } from 'vitest';
import { findWordLines } from './clips';
describe('findWordLines', () => {
  const seg = (idx: number, start: number, end: number, text: string, ids: (string | null)[]) => ({
    idx, start_ms: start, end_ms: end, text,
    tokens: text.split(' ').map((surface, i) => ({ surface, ...(ids[i] ? { vocabId: ids[i]! } : {}) })),
  });
  it('picks short real lines containing the word, spread across media', () => {
    const a = { mediaId: 'a', segments: [
      seg(0, 0, 2400, 'すみません', ['v:sumimasen']),
      seg(1, 3000, 9900, 'すみません 長い 長い 長い 長い 長い 長い', ['v:sumimasen']), // too long
      seg(2, 10000, 12000, 'はい', ['v:hai']),
      seg(3, 13000, 16000, 'あの すみません ちょっと', [null, 'v:sumimasen', 'v:chotto']),
    ] };
    const b = { mediaId: 'b', segments: [seg(0, 0, 2000, 'すみません！', ['v:sumimasen'])] };
    const lines = findWordLines([a, b], 'v:sumimasen', 3);
    expect(lines.map((l) => `${l.mediaId}:${l.idx}`)).toEqual(['a:0', 'b:0', 'a:3']);
    expect(findWordLines([a, b], 'v:nope')).toEqual([]);
  });
});
