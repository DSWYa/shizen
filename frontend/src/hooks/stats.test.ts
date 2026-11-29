import type { ReviewScheduleRow, Skill } from '@shizen/engine';
import { describe, expect, it } from 'vitest';
import { activityByDay, bandFor, idLabel, summarizeBySkill } from './stats';

function row(skill: Skill, stability: number, opts: Partial<ReviewScheduleRow> & { due?: string; state?: ReviewScheduleRow['memory']['state'] } = {}): ReviewScheduleRow {
  return {
    id: crypto.randomUUID(), user_id: 'local', created_at: '', updated_at: '', rev: 0, deleted_at: null,
    item_id: 'v:x', skill, successful_recalls: 0, suspended: false,
    memory: { due: opts.due ?? '2026-01-01T00:00:00.000Z', stability, difficulty: 5, elapsed_days: 0, scheduled_days: 0, reps: opts.state === 'new' ? 0 : 3, lapses: 0, state: opts.state ?? 'review', last_review: null },
    ...opts,
  };
}

describe('bandFor', () => {
  it('maps stability to bands', () => {
    expect(bandFor(row('reading', 0, { state: 'new' }))).toBe('new');
    expect(bandFor(row('reading', 2))).toBe('fragile');
    expect(bandFor(row('reading', 10))).toBe('steady');
    expect(bandFor(row('reading', 45))).toBe('strong');
  });
});

describe('summarizeBySkill', () => {
  it('returns every skill, counting bands and due items, skipping deleted and suspended rows', () => {
    const now = '2026-06-01T00:00:00.000Z';
    const s = summarizeBySkill([
      row('reading', 45),
      row('reading', 2, { due: '2026-07-01T00:00:00.000Z' }),
      row('listening', 10),
      row('listening', 10, { deleted_at: '2026-01-01' }),
      row('recall', 10, { suspended: true }),
    ], now);
    expect(s).toHaveLength(7);
    const reading = s.find((x) => x.skill === 'reading')!;
    expect(reading).toMatchObject({ total: 2, strong: 1, fragile: 1, due: 1 });
    expect(s.find((x) => x.skill === 'listening')!.total).toBe(1);
    expect(s.find((x) => x.skill === 'recall')!.total).toBe(0);
  });

  it('is all zeros for an empty database', () => {
    expect(summarizeBySkill([], new Date().toISOString()).every((x) => x.total === 0)).toBe(true);
  });
});

describe('activityByDay', () => {
  it('buckets timestamps into local days ending today', () => {
    const now = new Date(2026, 10, 29, 15, 0);
    const days = activityByDay([new Date(2026, 10, 29, 9).toISOString(), new Date(2026, 10, 29, 10).toISOString(), new Date(2026, 10, 27, 9).toISOString(), new Date(2026, 9, 1).toISOString()], 7, now);
    expect(days).toHaveLength(7);
    expect(days.at(-1)).toMatchObject({ key: '2026-11-29', count: 2 });
    expect(days.at(-3)!.count).toBe(1);
    expect(days.reduce((a, d) => a + d.count, 0)).toBe(3);
  });
});

it('idLabel strips the content prefix', () => {
  expect(idLabel('v:taberu')).toBe('taberu');
  expect(idLabel('plain')).toBe('plain');
});
