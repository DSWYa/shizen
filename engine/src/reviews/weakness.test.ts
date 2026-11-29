import { describe, expect, it } from 'vitest';
import { at, event } from './test-fixtures';
import { buildRecommendations, detectErrorPatterns, detectWeakPairs, weakKeys } from './weakness';

const NOW = at(40);

describe('detectWeakPairs', () => {
  it('flags a pair with a high recent again-rate', () => {
    const evs = [
      event('v:a', 'recall', 'good', at(30)),
      event('v:a', 'recall', 'again', at(32)),
      event('v:a', 'recall', 'again', at(34)),
      event('v:b', 'recall', 'good', at(30)),
      event('v:b', 'recall', 'good', at(32)),
      event('v:b', 'recall', 'again', at(34)),
      event('v:b', 'recall', 'good', at(35)),
      event('v:b', 'recall', 'good', at(36)),
    ];
    const weak = detectWeakPairs(evs, { now: NOW });
    expect(weak.map((w) => w.itemId)).toEqual(['v:a']);
    expect(weak[0]!.recentAgainRate).toBeCloseTo(2 / 3);
    expect(weak[0]!.lapses).toBe(2);
  });

  it('flags repeated lapses even when recent reviews are few', () => {
    const evs = ['good', 'again', 'good', 'again', 'good', 'again', 'good'].map((g, i) =>
      event('v:c', 'listening', g as 'good' | 'again', at(i * 5)),
    );
    const weak = detectWeakPairs(evs, { now: NOW, windowDays: 10 });
    expect(weak).toHaveLength(1);
    expect(weak[0]).toMatchObject({ itemId: 'v:c', skill: 'listening', lapses: 3 });
  });

  it('does not count initial failures of a never-learned item as lapses', () => {
    const evs = [event('v:d', 'reading', 'again', at(38)), event('v:d', 'reading', 'again', at(38.1))];
    expect(detectWeakPairs(evs, { now: NOW, minReviews: 5 })).toEqual([]);
  });

  it('ignores old-only evidence, future events and tombstones', () => {
    const evs = [
      event('v:e', 'reading', 'again', at(0)),
      event('v:e', 'reading', 'again', at(1)),
      event('v:e', 'reading', 'again', at(2)),
      event('v:f', 'reading', 'again', at(41)),
      event('v:g', 'reading', 'again', at(35), { deleted_at: at(36) }),
    ];
    expect(detectWeakPairs(evs, { now: NOW })).toEqual([]);
  });

  it('tracks skills independently', () => {
    const evs = [
      ...[30, 31, 32].map((d) => event('v:a', 'written_production', 'again', at(d))),
      ...[30, 31, 32].map((d) => event('v:a', 'reading', 'good', at(d))),
    ];
    expect([...weakKeys(evs, { now: NOW })]).toEqual(['v:a|written_production']);
  });
});

describe('detectErrorPatterns', () => {
  it('finds a recurring category across several items', () => {
    const evs = [
      event('v:a', 'written_production', 'again', at(35), { errors: ['particle'] }),
      event('v:b', 'written_production', 'hard', at(36), { errors: ['particle', 'typo'] }),
      event('v:c', 'grammar_application', 'again', at(37), { errors: ['particle'] }),
      event('v:d', 'reading', 'good', at(37)),
      event('v:a', 'written_production', 'again', at(38), { errors: ['typo'] }),
    ];
    const pats = detectErrorPatterns(evs, { now: NOW });
    expect(pats).toHaveLength(1);
    expect(pats[0]).toMatchObject({ category: 'particle', count: 3, skill: 'written_production', itemIds: ['v:a', 'v:b', 'v:c'] });
    expect(pats[0]!.share).toBeCloseTo(3 / 5);
  });

  it('does not treat one item repeating an error as a pattern', () => {
    const evs = [35, 36, 37].map((d) => event('v:a', 'written_production', 'again', at(d), { errors: ['conjugation'] }));
    expect(detectErrorPatterns(evs, { now: NOW })).toEqual([]);
  });
});

describe('buildRecommendations', () => {
  it('returns calm recommendations grouped by skill', () => {
    const evs = [
      event('v:a', 'written_production', 'again', at(35), { errors: ['particle'] }),
      event('v:b', 'written_production', 'again', at(36), { errors: ['particle'] }),
      event('v:c', 'written_production', 'again', at(37), { errors: ['particle'] }),
      ...[30, 31, 32].map((d) => event('v:x', 'listening', 'again', at(d))),
    ];
    const recs = buildRecommendations(evs, { now: NOW });
    expect(recs[0]).toMatchObject({ kind: 'error_pattern', skill: 'written_production' });
    expect(recs[0]!.reason).toMatch(/Particles came up in 3 recent answers/);
    const listening = recs.find((r) => r.skill === 'listening')!;
    expect(listening).toMatchObject({ kind: 'weak_items', itemIds: ['v:x'] });
    expect(listening.reason).toMatch(/1 item keeps slipping in listening/);
    for (const r of recs) expect(r.reason).not.toMatch(/fail|bad|penalt/i);
  });

  it('respects the limit and is empty with no evidence', () => {
    expect(buildRecommendations([], { now: NOW })).toEqual([]);
    const evs = ['v:a', 'v:b', 'v:c'].flatMap((id, i) =>
      (['reading', 'listening', 'recall'] as const).flatMap((s) => [30, 31, 32].map((d) => event(id, s, 'again', at(d + i * 0.01)))),
    );
    expect(buildRecommendations(evs, { now: NOW, limit: 2 })).toHaveLength(2);
  });
});
