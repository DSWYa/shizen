import { describe, expect, it } from 'vitest';
import { applyReview } from './fsrs';
import { capGradeForHint, isSuccessfulRecall, memoryEquals, rebuildSchedule, reconcileSchedule, scheduleKey } from './replay';
import { at, event, scheduleRow } from './test-fixtures';

describe('rebuildSchedule', () => {
  it('replays events per (item, skill) in reviewed_at order regardless of input order', () => {
    const evs = [
      event('v:taberu', 'reading', 'good', at(0)),
      event('v:taberu', 'reading', 'good', at(4)),
      event('v:taberu', 'recall', 'again', at(4)),
      event('v:taberu', 'reading', 'easy', at(15)),
    ];
    const forward = rebuildSchedule(evs);
    const shuffled = rebuildSchedule([evs[3]!, evs[1]!, evs[2]!, evs[0]!]);
    expect([...forward.entries()]).toEqual([...shuffled.entries()]);

    const reading = forward.get(scheduleKey('v:taberu', 'reading'))!;
    let expected = applyReview(null, 'good', at(0));
    expected = applyReview(expected, 'good', at(4));
    expected = applyReview(expected, 'easy', at(15));
    expect(reading.memory).toEqual(expected);
    expect(reading.event_count).toBe(3);
    expect(reading.successful_recalls).toBe(3);

    const recall = forward.get(scheduleKey('v:taberu', 'recall'))!;
    expect(recall.successful_recalls).toBe(0);
    expect(recall.event_count).toBe(1);
  });

  it('ignores tombstoned events and de-duplicates by id', () => {
    const a = event('v:mizu', 'listening', 'good', at(0), { id: 'same' });
    const dead = event('v:mizu', 'listening', 'again', at(1), { deleted_at: at(2) });
    const out = rebuildSchedule([a, { ...a }, dead]);
    const s = out.get(scheduleKey('v:mizu', 'listening'))!;
    expect(s.event_count).toBe(1);
    expect(s.memory.lapses).toBe(0);
  });

  it('breaks reviewed_at ties by id, deterministically', () => {
    const x = event('v:a', 'reading', 'again', at(1), { id: 'b' });
    const y = event('v:a', 'reading', 'easy', at(1), { id: 'a' });
    const one = rebuildSchedule([x, y]).get(scheduleKey('v:a', 'reading'))!;
    const two = rebuildSchedule([y, x]).get(scheduleKey('v:a', 'reading'))!;
    expect(one).toEqual(two);
    expect(one.last_event_id).toBe('b');
  });

  it('merging two devices\' logs gives the same result as one combined log (sync recovery)', () => {
    const phone = [event('v:a', 'recall', 'good', at(0)), event('v:a', 'recall', 'good', at(6))];
    const laptop = [event('v:a', 'recall', 'hard', at(3)), event('v:b', 'reading', 'good', at(3))];
    const merged = rebuildSchedule([...phone, ...laptop]);
    const reverse = rebuildSchedule([...laptop, ...phone]);
    expect([...merged.entries()]).toEqual([...reverse.entries()]);
    expect(merged.get(scheduleKey('v:a', 'recall'))!.event_count).toBe(3);
  });

  it('honours desired retention', () => {
    const evs = [event('v:a', 'recall', 'good', at(0))];
    const lo = rebuildSchedule(evs, { desiredRetention: 0.8 }).get(scheduleKey('v:a', 'recall'))!;
    const hi = rebuildSchedule(evs, { desiredRetention: 0.95 }).get(scheduleKey('v:a', 'recall'))!;
    expect(Date.parse(hi.memory.due)).toBeLessThan(Date.parse(lo.memory.due));
  });

  it('returns entries sorted by key', () => {
    const out = rebuildSchedule([event('v:z', 'reading', 'good', at(0)), event('v:a', 'reading', 'good', at(1))]);
    expect([...out.keys()]).toEqual(['v:a|reading', 'v:z|reading']);
  });
});

describe('successful recall rule', () => {
  it('counts good/easy without a hint only', () => {
    expect(isSuccessfulRecall({ grade: 'good' })).toBe(true);
    expect(isSuccessfulRecall({ grade: 'easy' })).toBe(true);
    expect(isSuccessfulRecall({ grade: 'hard' })).toBe(false);
    expect(isSuccessfulRecall({ grade: 'again' })).toBe(false);
    expect(isSuccessfulRecall({ grade: 'good', hinted: true })).toBe(false);
  });
  it('replay excludes hinted events', () => {
    const out = rebuildSchedule([
      event('v:a', 'reading', 'good', at(0), { hinted: true }),
      event('v:a', 'reading', 'good', at(3)),
    ]);
    expect(out.get(scheduleKey('v:a', 'reading'))!.successful_recalls).toBe(1);
  });
  it('caps hinted grades at hard', () => {
    expect(capGradeForHint('easy', true)).toBe('hard');
    expect(capGradeForHint('good', true)).toBe('hard');
    expect(capGradeForHint('again', true)).toBe('again');
    expect(capGradeForHint('easy', false)).toBe('easy');
  });
});

describe('reconcileSchedule', () => {
  it('keeps ids and suspension, creates missing rows, skips unchanged rows', () => {
    const evs = [event('v:a', 'reading', 'good', at(0)), event('v:b', 'reading', 'good', at(0))];
    const rebuilt = rebuildSchedule(evs);
    const aState = rebuilt.get('v:a|reading')!;
    const stale = scheduleRow('v:b', 'reading', applyReview(null, 'again', at(0)), { id: 'keep-me', suspended: true });
    const current = scheduleRow('v:a', 'reading', { ...aState.memory }, { successful_recalls: 1 });
    const untouched = scheduleRow('v:c', 'reading', applyReview(null, 'good', at(0)));
    let n = 0;
    const writes = reconcileSchedule([stale, current, untouched], rebuilt, () => `new-${++n}`);
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({ id: 'keep-me', suspended: true, item_id: 'v:b', successful_recalls: 1 });

    const fresh = reconcileSchedule([], rebuilt, () => `new-${++n}`);
    expect(fresh.map((w) => w.id)).toEqual(['new-1', 'new-2']);
  });

  it('compares memory field-wise, ignoring key order', () => {
    const m = applyReview(null, 'good', at(0));
    const reordered = Object.fromEntries(Object.entries(m).reverse()) as typeof m;
    expect(memoryEquals(m, reordered)).toBe(true);
    expect(memoryEquals(m, { ...m, reps: 9 })).toBe(false);
  });
});
