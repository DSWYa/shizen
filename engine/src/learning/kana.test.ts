import { describe, expect, it } from 'vitest';
import { content } from '../content';
import type { ReviewScheduleRow } from '../types';
import { encodeStrokes, kanaAnchorWord, kanaPracticeQueue } from './kana';

const kana = content.bundle.kana;
const NOW = '2026-12-01T00:00:00.000Z';

const row = (char: string, over: Partial<ReviewScheduleRow['memory']> = {}): ReviewScheduleRow => ({
  id: char, user_id: 'u', created_at: '', updated_at: '', rev: 1, deleted_at: null,
  item_id: `kana:${char}`, skill: 'handwriting', successful_recalls: 0, suspended: false,
  memory: { due: NOW, stability: 2, difficulty: 5, elapsed_days: 0, scheduled_days: 2, reps: 2, lapses: 0, state: 'review', last_review: '2026-11-29T00:00:00.000Z', ...over },
});

describe('kanaPracticeQueue', () => {
  it('starts a new learner with a few hiragana in teaching order', () => {
    const q = kanaPracticeQueue({ kana, rows: [], now: NOW });
    expect(q.map((t) => t.kanaId)).toEqual(['kana:あ', 'kana:い', 'kana:う', 'kana:え', 'kana:お']);
    expect(q.every((t) => t.reason === 'new')).toBe(true);
  });

  it('puts flagged-hard kana before new ones and adds a confusable for contrast', () => {
    const rows = [row('ぬ', { state: 'new', reps: 0, last_review: null }), row('め', { due: '2026-12-20T00:00:00.000Z' })];
    const q = kanaPracticeQueue({ kana, rows, now: NOW });
    expect(q[0]).toEqual({ kanaId: 'kana:ぬ', reason: 'flagged' });
    expect(q[1]).toEqual({ kanaId: 'kana:め', reason: 'contrast' });
  });

  it('skips a look-alike that was written in the last 12 hours', () => {
    const rows = [row('ぬ', { state: 'new', reps: 0, last_review: null }), row('め', { due: '2026-12-20T00:00:00.000Z', last_review: '2026-11-30T20:00:00.000Z' })];
    const q = kanaPracticeQueue({ kana, rows, now: NOW });
    expect(q.map((t) => t.kanaId)).not.toContain('kana:め');
  });

  it('due reviews come first, oldest first', () => {
    const rows = [row('か', { due: '2026-11-30T00:00:00.000Z' }), row('さ', { due: '2026-11-20T00:00:00.000Z' })];
    const q = kanaPracticeQueue({ kana, rows, now: NOW });
    expect(q.slice(0, 2).map((t) => t.kanaId)).toEqual(['kana:さ', 'kana:か']);
  });

  it('never exceeds the session size and skips combinations like きゃ', () => {
    const q = kanaPracticeQueue({ kana, rows: [], now: NOW, size: 3, script: 'both' });
    expect(q).toHaveLength(3);
    for (const t of kanaPracticeQueue({ kana, rows: [], now: NOW, size: 200, script: 'both' })) expect([...t.kanaId.slice(5)]).toHaveLength(1);
  });

  it('respects the script choice', () => {
    const q = kanaPracticeQueue({ kana, rows: [], now: NOW, script: 'katakana' });
    expect(q[0]!.kanaId).toBe('kana:ア');
  });
});

describe('kanaAnchorWord', () => {
  it('finds a real word containing the kana', () => {
    const w = kanaAnchorWord(content, 'す');
    expect(w?.reading).toContain('す');
  });
});

describe('encodeStrokes', () => {
  it('scales to 0-1000 and drops near-duplicate points but keeps endpoints', () => {
    const stroke = [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }, { x: 100, y: 100 }, { x: 200, y: 200 }];
    const enc = encodeStrokes([stroke], 200, 200);
    expect(enc[0]![0]).toEqual([0, 0]);
    expect(enc[0]!.at(-1)).toEqual([1000, 1000]);
    expect(enc[0]!.length).toBeLessThan(stroke.length);
  });

  it('caps the total number of points', () => {
    const long = Array.from({ length: 2000 }, (_, i) => ({ x: i, y: i % 300 }));
    const enc = encodeStrokes([long, long], 2000, 300, 1, 600);
    expect(enc.flat().length).toBeLessThanOrEqual(600);
  });
});
