import { describe, expect, it } from 'vitest';
import type { VocabularyItem } from '../types';
import {
  DEFAULT_PRIORITY_WEIGHTS,
  interestScore,
  mediaExposureScore,
  priorityBreakdown,
  priorityScore,
  rankVocabulary,
  resolveWeights,
  topicsForInterests,
} from './priority';

const item = (over: Partial<VocabularyItem> = {}): VocabularyItem => ({
  id: 'v:test', written: 'テスト', reading: 'テスト', meanings: ['test'], pos: 'noun', milestones: ['m:order-food'],
  topics: ['food'], intent: 'active', registers: ['neutral'],
  priority: { spokenFrequency: 0.5, usefulness: 0.5, personalInterest: 0.5 }, kanji: [], ...over,
});

describe('priority heuristic', () => {
  it('uses the brief weights by default', () => {
    expect(DEFAULT_PRIORITY_WEIGHTS).toEqual({ spokenFrequency: 0.3, usefulness: 0.3, personalInterest: 0.2, lessonRelevance: 0.1, mediaExposure: 0.1 });
  });

  it('computes the weighted sum', () => {
    const it = item({ priority: { spokenFrequency: 1, usefulness: 0.5, personalInterest: 0 } });
    // 0.3*1 + 0.3*0.5 + 0.2*0 + 0.1*1 (active milestone) + 0.1*0
    expect(priorityScore({ item: it, activeMilestoneId: 'm:order-food' })).toBeCloseTo(0.55);
    expect(priorityScore({ item: it, activeMilestoneId: 'm:other' })).toBeCloseTo(0.45);
  });

  it('accepts partial overrides and normalises by the weight sum', () => {
    const it = item({ priority: { spokenFrequency: 1, usefulness: 0, personalInterest: 0 } });
    expect(priorityScore({ item: it }, { spokenFrequency: 1, usefulness: 0, personalInterest: 0, lessonRelevance: 0, mediaExposure: 0 })).toBeCloseTo(1);
    expect(priorityScore({ item: it }, { spokenFrequency: 0.6 })).toBeCloseTo(0.6 / 1.3);
    expect(priorityScore({ item: it }, { spokenFrequency: 0, usefulness: 0, personalInterest: 0, lessonRelevance: 0, mediaExposure: 0 })).toBe(0);
  });

  it('sanitises bad weights', () => {
    expect(resolveWeights({ usefulness: -1, mediaExposure: Number.NaN })).toMatchObject({ usefulness: 0, mediaExposure: 0, spokenFrequency: 0.3 });
    expect(resolveWeights(null)).toEqual(DEFAULT_PRIORITY_WEIGHTS);
  });

  it('boosts personal interest when topics match interests (with aliases)', () => {
    const game = item({ topics: ['gaming'], priority: { spokenFrequency: 0.5, usefulness: 0.5, personalInterest: 0.2 } });
    expect(interestScore(game, [])).toBeCloseTo(0.2);
    expect(interestScore(game, ['Games'])).toBeCloseTo(1);
    expect(interestScore(game, ['music'])).toBeCloseTo(0.2);
    expect(topicsForInterests(['computers', ' anime '])).toEqual(new Set(['tech', 'anime-manga']));
  });

  it('saturates media exposure', () => {
    expect(mediaExposureScore(0)).toBe(0);
    expect(mediaExposureScore(-3)).toBe(0);
    expect(mediaExposureScore(5)).toBeCloseTo(0.632, 2);
    expect(mediaExposureScore(1000)).toBeLessThanOrEqual(1);
    const b = priorityBreakdown({ item: item(), mediaEncounters: 5 });
    expect(b.components.mediaExposure).toBeCloseTo(0.632, 2);
  });

  it('clamps out-of-range item scores', () => {
    const it = item({ priority: { spokenFrequency: 7, usefulness: -2, personalInterest: 0.5 } });
    const b = priorityBreakdown({ item: it });
    expect(b.components.spokenFrequency).toBe(1);
    expect(b.components.usefulness).toBe(0);
    expect(b.score).toBeGreaterThanOrEqual(0);
    expect(b.score).toBeLessThanOrEqual(1);
  });

  it('ranks items, keeping input order on ties', () => {
    const a = item({ id: 'v:a' });
    const b = item({ id: 'v:b', priority: { spokenFrequency: 0.9, usefulness: 0.9, personalInterest: 0.9 } });
    const c = item({ id: 'v:c' });
    expect(rankVocabulary([a, b, c]).map((r) => r.item.id)).toEqual(['v:b', 'v:a', 'v:c']);
    const ranked = rankVocabulary([a, c], { mediaEncounters: new Map([['v:c', 10]]) });
    expect(ranked[0]!.item.id).toBe('v:c');
  });
});
