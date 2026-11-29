import { describe, expect, it } from 'vitest';
import { recognitionVsProduction, approxRetrievability, summarizeMastery, weakestItems } from './mastery';
import { row } from './test-helpers';

const NOW = '2026-11-29T00:00:00.000Z';

describe('approxRetrievability', () => {
  it('is 0.9 at t = S and 1 at t = 0', () => {
    expect(approxRetrievability(0, 10)).toBeCloseTo(1);
    expect(approxRetrievability(10, 10)).toBeCloseTo(0.9);
    expect(approxRetrievability(10, 10, 0.5)).toBeCloseTo(0.9);
    expect(approxRetrievability(100, 10)).toBeLessThan(0.9);
    expect(approxRetrievability(5, 0)).toBe(0);
  });
});

describe('summarizeMastery', () => {
  const rows = [
    row('v:a', 'reading', { stability: 30, state: 'review', last_review: '2026-11-28T00:00:00.000Z', due: '2026-12-20T00:00:00.000Z' }),
    row('v:b', 'reading', { stability: 2, state: 'learning', lapses: 2, due: '2026-11-28T00:00:00.000Z' }),
    row('v:c', 'reading', { stability: 0, state: 'new', reps: 0, last_review: null }),
    row('v:a', 'written_production', { stability: 1, state: 'relearning', lapses: 1 }),
    row('v:d', 'reading', {}, { suspended: true }),
    row('v:e', 'reading', {}, { deleted_at: NOW }),
    row('kana:ぬ', 'handwriting', { stability: 4 }),
  ];
  const s = summarizeMastery(rows, { now: NOW });

  it('counts states per skill and tracks recognition and production separately', () => {
    expect(s.reading).toMatchObject({ tracked: 3, new: 1, learning: 1, review: 1, mature: 1, suspended: 1, lapses: 2, due: 1 });
    expect(s.written_production).toMatchObject({ tracked: 1, relearning: 1, mature: 0 });
    expect(s.listening.tracked).toBe(0);
    expect(s.listening.estimatedRetention).toBeNull();
  });

  it('estimates retention and strength', () => {
    expect(s.reading.averageStability).toBeCloseTo(16);
    expect(s.reading.estimatedRetention).toBeGreaterThan(0.5);
    expect(s.reading.estimatedRetention).toBeLessThanOrEqual(1);
    expect(s.reading.strength).toBeCloseTo((1 + 2 / 21) / 3);
    const rp = recognitionVsProduction(s);
    expect(rp.recognition).toBeGreaterThan(rp.production);
  });

  it('filters by kind and item ids', () => {
    const kana = summarizeMastery(rows, { now: NOW, kind: 'kana' });
    expect(kana.handwriting.tracked).toBe(1);
    expect(kana.reading.tracked).toBe(0);
    expect(summarizeMastery(rows, { now: NOW, itemIds: ['v:a'] }).reading.tracked).toBe(1);
  });

  it('lists the weakest items for a skill', () => {
    expect(weakestItems(rows, 'reading')).toEqual(['v:b', 'v:a']);
  });
});
