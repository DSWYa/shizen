import { describe, expect, it } from 'vitest';
import type { Skill } from '../types';
import { applyReview, newMemory } from './fsrs';
import { buildQueue, dailyLoadEstimate, interleave, SESSION_BUDGET } from './queue';
import { at, scheduleRow } from './test-fixtures';

/** A review-state row last reviewed at `lastDay` with a stability shaped by `goods` successes. */
function reviewed(itemId: string, skill: Skill, lastDay: number, goods = 1) {
  let m = applyReview(null, 'good', at(lastDay - 100));
  for (let i = 1; i < goods; i++) m = applyReview(m, 'good', m.due);
  // Shift so the last review happened at `lastDay`.
  const shift = Date.parse(at(lastDay)) - Date.parse(m.last_review!);
  m = { ...m, last_review: at(lastDay), due: new Date(Date.parse(m.due) + shift).toISOString() };
  return scheduleRow(itemId, skill, m);
}

const NOW = at(0);

describe('buildQueue budgets', () => {
  it('uses mode budgets: low_energy 3, normal 10, deep_dive 30', () => {
    const rows = Array.from({ length: 50 }, (_, i) => reviewed(`v:${i}`, 'reading', -30));
    expect(buildQueue(rows, NOW, { mode: 'low_energy' }).tasks).toHaveLength(3);
    expect(buildQueue(rows, NOW, { mode: 'normal' }).tasks).toHaveLength(10);
    expect(buildQueue(rows, NOW, { mode: 'deep_dive' }).tasks).toHaveLength(30);
    expect(SESSION_BUDGET.normal).toBe(10);
  });

  it('never dumps a backlog after missed days and reports the remainder', () => {
    const rows = Array.from({ length: 200 }, (_, i) => reviewed(`v:${i}`, i % 2 ? 'reading' : 'listening', -60 - (i % 30)));
    const q = buildQueue(rows, NOW, { mode: 'normal' });
    expect(q.tasks).toHaveLength(10);
    expect(q.dueTotal).toBe(200);
    expect(q.remainingDue).toBe(190);
    expect(q.sessionsToClear).toBe(19);
    expect(q.newIncluded).toBe(0);
  });

  it('excludes suspended, deleted and not-yet-due rows', () => {
    const rows = [
      reviewed('v:a', 'reading', -30),
      { ...reviewed('v:b', 'reading', -30), suspended: true },
      { ...reviewed('v:c', 'reading', -30), deleted_at: at(-1) },
      reviewed('v:d', 'reading', 0),
    ];
    const q = buildQueue(rows, NOW);
    expect(q.tasks.map((t) => t.itemId)).toEqual(['v:a']);
    expect(q.nextDueAt).not.toBeNull();
    expect(Date.parse(q.nextDueAt!)).toBeGreaterThan(Date.parse(NOW));
  });

  it('returns an empty queue honestly when nothing is due', () => {
    const q = buildQueue([reviewed('v:a', 'reading', 0)], NOW);
    expect(q.tasks).toEqual([]);
    expect(q.dueTotal).toBe(0);
    expect(q.estimatedMinutes).toBe(0);
  });
});

describe('buildQueue ordering', () => {
  it('ranks by retrievability, not by days overdue', () => {
    const mem = (stability: number, lastDay: number, dueDay: number) => ({
      ...newMemory(at(lastDay)), state: 'review' as const, reps: 3, stability, stability_fast: stability, difficulty: 5,
      last_review: at(lastDay), due: at(dueDay), scheduled_days: dueDay - lastDay,
    });
    // Stable item, long overdue in days but still well remembered.
    const stable = scheduleRow('v:stable', 'reading', mem(200, -260, -60));
    // Fragile item, only just due but low retrievability.
    const fragile = scheduleRow('v:fragile', 'listening', mem(1, -12, -10));
    const daysOverdue = (r: typeof stable) => (Date.parse(NOW) - Date.parse(r.memory.due)) / 86_400_000;
    expect(daysOverdue(stable)).toBeGreaterThan(daysOverdue(fragile));
    const q = buildQueue([stable, fragile], NOW, { budget: 1 });
    expect(q.tasks[0]!.itemId).toBe('v:fragile');
  });

  it('boosts weak pairs and labels them', () => {
    const a = reviewed('v:a', 'reading', -30);
    const b = reviewed('v:b', 'reading', -30);
    const q = buildQueue([a, b], NOW, { budget: 1, weakKeys: new Set(['v:b|reading']) });
    expect(q.tasks[0]).toMatchObject({ itemId: 'v:b', reason: 'weakness' });
  });

  it('interleaves skills and never repeats an item back to back', () => {
    const rows = [
      reviewed('v:a', 'reading', -30), reviewed('v:a', 'listening', -30),
      reviewed('v:b', 'reading', -30), reviewed('v:c', 'reading', -30),
      reviewed('v:d', 'listening', -30), reviewed('v:e', 'recall', -30),
    ];
    const q = buildQueue(rows, NOW, { budget: 6 });
    for (let i = 1; i < q.tasks.length; i++) expect(q.tasks[i]!.itemId).not.toBe(q.tasks[i - 1]!.itemId);
    const sameSkillRuns = q.tasks.filter((t, i) => i > 0 && t.skill === q.tasks[i - 1]!.skill).length;
    expect(sameSkillRuns).toBeLessThanOrEqual(1);
  });

  it('limits tasks per item', () => {
    const skills: Skill[] = ['reading', 'listening', 'recall', 'written_production'];
    const rows = skills.map((s) => reviewed('v:a', s, -30));
    expect(buildQueue(rows, NOW, { maxPerItem: 2 }).tasks).toHaveLength(2);
  });

  it('is deterministic', () => {
    const rows = Array.from({ length: 20 }, (_, i) => reviewed(`v:${i}`, (['reading', 'recall'] as const)[i % 2]!, -20 - i));
    expect(buildQueue(rows, NOW)).toEqual(buildQueue([...rows].reverse(), NOW));
  });
});

describe('new items', () => {
  it('fill only free space, capped per mode, highest priority first', () => {
    const rows = [reviewed('v:a', 'reading', -30), scheduleRow('v:new1', 'reading', newMemory(at(-1)))];
    const q = buildQueue(rows, NOW, {
      mode: 'normal',
      newCandidates: [
        { itemId: 'v:n-lo', skill: 'recall', priority: 0.1 },
        { itemId: 'v:n-hi', skill: 'recall', priority: 0.9 },
        { itemId: 'v:n-mid', skill: 'recall', priority: 0.6 },
        { itemId: 'v:a', skill: 'reading', priority: 1 }, // already reviewed: ignored
      ],
    });
    expect(q.newIncluded).toBe(3);
    expect(q.newAvailable).toBe(4);
    const newIds = q.tasks.filter((t) => t.reason === 'new').map((t) => t.itemId).sort();
    expect(newIds).toEqual(['v:n-hi', 'v:n-mid', 'v:new1'].sort());
    expect(q.tasks.find((t) => t.reason === 'due')!.priority).toBeGreaterThan(q.tasks.find((t) => t.reason === 'new')!.priority);
  });

  it('are not added in low energy mode or while reviews are waiting', () => {
    const cands = [{ itemId: 'v:n', skill: 'recall' as const, priority: 1 }];
    expect(buildQueue([], NOW, { mode: 'low_energy', newCandidates: cands }).newIncluded).toBe(0);
    const backlog = Array.from({ length: 12 }, (_, i) => reviewed(`v:${i}`, 'reading', -30));
    expect(buildQueue(backlog, NOW, { mode: 'normal', newCandidates: cands }).newIncluded).toBe(0);
  });

  it('never offers suspended pairs as new', () => {
    const rows = [scheduleRow('v:s', 'reading', newMemory(at(-1)), { suspended: true })];
    const q = buildQueue(rows, NOW, { newCandidates: [{ itemId: 'v:s', skill: 'reading', priority: 1 }] });
    expect(q.tasks).toEqual([]);
  });
});

describe('estimates', () => {
  it('estimates session minutes from skills', () => {
    const rows = Array.from({ length: 3 }, (_, i) => reviewed(`v:${i}`, 'written_production', -30));
    expect(buildQueue(rows, NOW).estimatedMinutes).toBe(3); // 3 x 45s = 135s -> 3 min
  });

  it('dailyLoadEstimate counts the next 24h, separate from the capped session', () => {
    const rows = [
      ...Array.from({ length: 30 }, (_, i) => reviewed(`v:${i}`, 'reading', -30)),
      reviewed('v:later', 'reading', 0), // due in a few days
    ];
    const est = dailyLoadEstimate(rows, NOW, { mode: 'low_energy' });
    expect(est.reviewsDue).toBe(30);
    expect(est.minutes).toBe(10); // 30 x 20s
    expect(est.sessionMinutes).toBe(1); // 3 x 20s
    expect(est.newItems).toBe(0);
  });
});

describe('interleave', () => {
  it('keeps order when there is nothing to fix', () => {
    const t = (itemId: string, skill: Skill) => ({ itemId, skill, reason: 'due' as const, priority: 1 });
    const input = [t('a', 'reading'), t('b', 'recall'), t('c', 'reading')];
    expect(interleave(input)).toEqual(input);
    expect(interleave([t('a', 'reading'), t('a', 'recall')])).toHaveLength(2);
  });
});
