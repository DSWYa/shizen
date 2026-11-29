import { describe, expect, it } from 'vitest';
import { selectClips } from './clips';
import {
  computeMediaStats, coverageBreakdown, difficulty, estimatedCoverage, isDialogueSegment, newVocabCandidates, speechRate, uniqueVocab,
} from './coverage';
import { LEXICON_FIXTURE, SRT_FIXTURE } from './fixtures/subtitles';
import { buildLinker } from './link';
import { parseSrt } from './parse-srt';
import type { TokenizedSegment } from './types';

const linker = buildLinker(LEXICON_FIXTURE);
const seg = (idx: number, start: number | null, end: number | null, text: string): TokenizedSegment => ({
  idx, start_ms: start, end_ms: end, text, tokens: linker.link(text),
});
const srt = parseSrt(SRT_FIXTURE).segments.map((s) => ({ ...s, tokens: linker.link(s.text) }));

describe('coverage', () => {
  it('counts known word tokens over counted tokens, ignoring SFX segments and unlinked particles', () => {
    const known = new Set(['v:ohayou', 'v:kyou']);
    const b = coverageBreakdown(srt, known);
    // words: おはよう 今日 ラーメン 食べました 本当 ; は を に are function words and unlinked
    expect(b).toMatchObject({ known: 2, unknown: 3, unlinked: 0, counted: 5 });
    expect(estimatedCoverage(srt, known)).toBeCloseTo(0.4);
    expect(estimatedCoverage([], known)).toBe(0);
  });
  it('treats unlinked words as unknown', () => {
    const b = coverageBreakdown([seg(0, 0, 1000, '今日はスマホ')], new Set(['v:kyou']));
    expect(b).toMatchObject({ known: 1, unknown: 1, unlinked: 1 });
  });
  it('detects dialogue segments', () => {
    expect(isDialogueSegment({ text: '［拍手］' })).toBe(false);
    expect(isDialogueSegment({ text: '［拍手］はい' })).toBe(true);
  });
  it('lists unique vocab and new candidates by frequency', () => {
    const segs = [seg(0, 0, 1, '駅、駅、どこ'), seg(1, 1, 2, '今日はスマホ')];
    const u = uniqueVocab(segs);
    expect([...u.linked].sort()).toEqual(['v:doko', 'v:eki', 'v:kyou']);
    expect([...u.unlinked]).toEqual(['スマホ']);
    expect(u.total).toBe(4);
    expect(newVocabCandidates(segs, new Set(['v:kyou']))).toEqual(['v:eki', 'v:doko']);
  });
  it('computes speech rate and a bounded difficulty heuristic', () => {
    expect(speechRate([seg(0, 0, 2000, 'おはよう')])).toBeCloseTo(2);
    expect(speechRate([seg(0, null, null, 'おはよう')])).toBeNull();
    const all = new Set(LEXICON_FIXTURE.map((e) => e.id));
    expect(difficulty(srt, all)).toBeLessThan(difficulty(srt, new Set()));
    expect(difficulty(srt, new Set())).toBeLessThanOrEqual(1);
    expect(difficulty([], all)).toBe(0);
  });
  it('builds MediaStats', () => {
    const s = computeMediaStats(srt, new Set(['v:ohayou']), new Date('2026-01-01T00:00:00Z'));
    expect(s).toMatchObject({ segmentCount: 4, uniqueVocab: 5, computedAt: '2026-01-01T00:00:00.000Z' });
    expect(s.estimatedCoverage).toBeCloseTo(0.2);
    expect(s.newVocabCandidates).toContain('v:taberu');
  });
});

describe('selectClips', () => {
  const known = new Set(['v:kyou', 'v:ramen', 'v:ohayou', 'v:eki', 'v:doko']);
  it('picks 3-10 s dialogue windows with 1-3 unknowns', () => {
    const segs = [
      seg(0, 0, 4000, '今日はラーメンを食べました。'), // 3 known + 1 unknown (食べる)
      seg(1, 5000, 6000, '［拍手］'),
      seg(2, 20000, 25000, '今日はラーメン'), // no unknown
      seg(3, 40000, 45000, '本当に食べる？暑い！読む'), // 4 unknown
    ];
    const clips = selectClips(segs, known);
    expect(clips).toHaveLength(1);
    expect(clips[0]).toMatchObject({ segmentIdxs: [0], start_ms: 0, end_ms: 4000, unknown: ['v:taberu'] });
  });
  it('merges adjacent short cues to reach the minimum length', () => {
    const segs = [seg(0, 0, 1500, 'おはよう'), seg(1, 1800, 3500, '駅はどこ'), seg(2, 3700, 5000, '本当')];
    const clips = selectClips(segs, known);
    expect(clips[0]!.segmentIdxs).toEqual([1, 2]); // [0,1] has no unknown word
    expect(clips[0]!.end_ms).toBe(5000);
  });
  it('does not merge across long gaps or beyond the maximum', () => {
    const segs = [seg(0, 0, 1500, 'おはよう'), seg(1, 5000, 6000, '本当')];
    expect(selectClips(segs, known)).toEqual([]);
    expect(selectClips([seg(0, 0, 12000, '本当に今日')], known)).toEqual([]);
  });
  it('returns non-overlapping clips, best first, and ignores untimed text', () => {
    const segs = [seg(0, 0, 5000, '今日は駅で本当'), seg(1, 1000, 6000, '今日は駅で本当'), seg(2, null, null, '今日は駅で本当')];
    const clips = selectClips(segs, known);
    expect(clips).toHaveLength(1);
  });
});
