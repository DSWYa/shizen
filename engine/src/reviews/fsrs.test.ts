import { DefaultScheduler, Rating } from 'ts-fsrs';
import { describe, expect, it } from 'vitest';
import {
  applyReview,
  formatInterval,
  gradeToRating,
  newMemory,
  previewIntervals,
  ratingToGrade,
  retrievability,
} from './fsrs';

const T0 = '2026-01-01T00:00:00.000Z';
const day = (n: number) => new Date(Date.parse(T0) + n * 86_400_000).toISOString();

describe('grade <-> rating', () => {
  it('round-trips', () => {
    for (const g of ['again', 'hard', 'good', 'easy'] as const) expect(ratingToGrade(gradeToRating(g))).toBe(g);
    expect(gradeToRating('good')).toBe(Rating.Good);
    expect(() => ratingToGrade(9)).toThrow();
  });
});

describe('applyReview', () => {
  it('schedules a first good review into the future and counts a rep', () => {
    const m = applyReview(null, 'good', T0);
    expect(m.reps).toBe(1);
    expect(m.lapses).toBe(0);
    expect(m.last_review).toBe(T0);
    expect(Date.parse(m.due)).toBeGreaterThan(Date.parse(T0));
    expect(m.stability).toBeGreaterThan(0);
    expect(m.stability_fast).toBeGreaterThan(0);
  });

  it('matches the ts-fsrs DefaultScheduler preset (FSRS-7, no fuzz)', async () => {
    const ref = await DefaultScheduler({ desiredRetention: 0.9 });
    let card = ref.newCard({ now: new Date(T0) });
    let mem = null as ReturnType<typeof applyReview> | null;
    const steps: [number, 'again' | 'hard' | 'good' | 'easy'][] = [
      [0, 'good'], [5, 'good'], [20, 'again'], [20.01, 'good'], [40, 'hard'], [90, 'easy'],
    ];
    for (const [d, g] of steps) {
      const now = new Date(day(d));
      card = ref.review({ card, grade: gradeToRating(g), now }).card;
      mem = applyReview(mem, g, now);
      expect(mem.due).toBe(card.dueAt.toISOString());
      expect(mem.stability).toBeCloseTo(card.stability, 10);
      expect(mem.difficulty).toBeCloseTo(card.difficulty, 10);
      expect(mem.reps).toBe(card.reps);
      expect(mem.lapses).toBe(card.lapses);
    }
    expect(mem!.lapses).toBe(1);
  });

  it('is pure and deterministic', () => {
    const a = applyReview(null, 'good', T0);
    const snapshot = JSON.stringify(a);
    const b1 = applyReview(a, 'good', day(5));
    const b2 = applyReview(a, 'good', day(5));
    expect(b1).toEqual(b2);
    expect(JSON.stringify(a)).toBe(snapshot);
  });

  it('again on a review card is a lapse and enters relearning', () => {
    const a = applyReview(null, 'good', T0);
    const b = applyReview(a, 'again', day(6));
    expect(b.lapses).toBe(1);
    expect(b.state).toBe('relearning');
    expect(Date.parse(b.due) - Date.parse(day(6))).toBeLessThan(86_400_000);
  });

  it('higher desired retention gives shorter intervals', () => {
    const lo = applyReview(null, 'good', T0, { desiredRetention: 0.8 });
    const hi = applyReview(null, 'good', T0, { desiredRetention: 0.95 });
    expect(Date.parse(hi.due)).toBeLessThan(Date.parse(lo.due));
  });

  it('clamps a review timestamp earlier than the last review (clock skew)', () => {
    const a = applyReview(null, 'good', day(1));
    const b = applyReview(a, 'good', day(0));
    expect(b.last_review).toBe(day(1));
    expect(b.elapsed_days).toBe(0);
  });

  it('records elapsed days since the previous review', () => {
    const a = applyReview(null, 'good', T0);
    const b = applyReview(a, 'good', day(3));
    expect(b.elapsed_days).toBeCloseTo(3, 6);
  });

  it('accepts a legacy memory without FSRS-7 extras', () => {
    const a = applyReview(null, 'good', T0);
    const { stability_fast: _sf, learning_step: _ls, ...legacy } = a;
    const b = applyReview(legacy, 'good', day(5));
    expect(Date.parse(b.due)).toBeGreaterThan(Date.parse(day(5)));
  });
});

describe('previewIntervals', () => {
  it('orders intervals again <= hard <= good <= easy', () => {
    const p = previewIntervals(applyReview(null, 'good', T0), day(5));
    expect(p.again.intervalDays).toBeLessThanOrEqual(p.hard.intervalDays);
    expect(p.hard.intervalDays).toBeLessThanOrEqual(p.good.intervalDays);
    expect(p.good.intervalDays).toBeLessThanOrEqual(p.easy.intervalDays);
    expect(p.again.label).toMatch(/m$/);
  });
  it('works for unseen items', () => {
    const p = previewIntervals(null, T0);
    expect(p.again.label).toBe('1m');
  });
});

describe('retrievability', () => {
  it('is 0 for new, near 1 right after review, and decays', () => {
    expect(retrievability(newMemory(T0), T0)).toBe(0);
    const m = applyReview(null, 'good', T0);
    const r0 = retrievability(m, T0);
    const r10 = retrievability(m, day(10));
    const r60 = retrievability(m, day(60));
    expect(r0).toBeGreaterThan(0.99);
    expect(r10).toBeLessThan(r0);
    expect(r60).toBeLessThan(r10);
  });
});

describe('formatInterval', () => {
  it.each([
    [0.0001, '<1m'], [1 / 1440, '1m'], [10 / 1440, '10m'], [3 / 24, '3h'], [4.4, '4d'], [95, '3mo'], [500, '1.4y'], [3650, '10y'],
  ])('%s days -> %s', (d, label) => expect(formatInterval(d)).toBe(label));
});
