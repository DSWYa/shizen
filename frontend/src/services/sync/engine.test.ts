import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReviewScheduleRow, UserPreferencesRow, UserVocabularyRow } from '@shizen/engine';
import { db, LOCAL_USER_ID, putRow, setCurrentUserId, softDelete } from '../db';
import { listOpenConflicts, onScheduleConflict, pendingScheduleRecomputes, resolveConflict } from './conflicts';
import { claimLocalData, pendingCount, runSyncCycle } from './engine';
import { FakeServer } from './fake-server';

const UID = '0b6f6c7e-1111-4c1a-9c55-000000000001';

const vocab = (id: string, item_id: string, status: UserVocabularyRow['status'] = 'learning') => ({
  id, item_id, status, intent_override: null, first_seen_at: null, media_encounters: 0, notes: null,
});

const prefs = (id: string, daily_mode: UserPreferencesRow['daily_mode'] = 'normal') => ({
  id, daily_mode, interests: ['anime'], immersion_level: 0, show_romaji: false,
  priority_weights: null, script_thresholds: null, desired_retention: 0.9,
});

const schedule = (id: string, item_id: string, reps: number) => ({
  id, item_id, skill: 'reading' as const, successful_recalls: 0, suspended: false,
  memory: { due: '2026-12-01T00:00:00.000Z', stability: 1, difficulty: 5, elapsed_days: 0, scheduled_days: 1,
    reps, lapses: 0, state: 'learning' as const, last_review: null },
});

const event = (id: string) => ({
  id, item_id: 'v:taberu', skill: 'reading' as const, grade: 'good' as const, reviewed_at: '2026-11-29T09:00:00.000Z',
  exercise_type: 'meaning_recall' as const, sentence_id: null, errors: [], duration_ms: 1200, lesson_id: null, hinted: false,
});

let server: FakeServer;

beforeEach(async () => {
  await db.delete();
  await db.open();
  server = new FakeServer(UID);
  setCurrentUserId(UID);
});

afterEach(() => setCurrentUserId(LOCAL_USER_ID));

describe('push', () => {
  it('sends new rows, adopts server rev/timestamps and clears the outbox', async () => {
    await putRow('user_vocabulary', vocab('a1', 'v:taberu'));
    await putRow('user_vocabulary', vocab('a1', 'v:taberu', 'known')); // two writes, one row
    expect(await pendingCount()).toBe(1);

    const result = await runSyncCycle(server.transport(), UID);

    expect(result.pushed).toBe(1);
    expect(await pendingCount()).toBe(0);
    const local = await db.user_vocabulary.get('a1');
    expect(local?.rev).toBe(1);
    expect(local?.status).toBe('known');
    expect(local?.updated_at).toMatch(/Z$/); // normalised from +00:00
    expect(server.table('user_vocabulary').get('a1')?.status).toBe('known');
  });

  it('batches pushes per table', async () => {
    for (let i = 0; i < 5; i++) await putRow('lessons', { id: `l${i}`, mode: 'normal', lesson_template_id: null, started_at: '2026-11-29T09:00:00.000Z', completed_at: null, summary: { newItems: [], reviewedItems: [] } });
    await runSyncCycle(server.transport(), UID, { pushBatchSize: 2 });
    expect(server.pushCalls).toBe(3);
    expect(server.table('lessons').size).toBe(5);
  });

  it('keeps the outbox intact when the server is unreachable', async () => {
    await putRow('user_vocabulary', vocab('a1', 'v:taberu'));
    server.offline = true;
    await expect(runSyncCycle(server.transport(), UID)).rejects.toThrow();
    expect(await pendingCount()).toBe(1);
    server.offline = false;
    await runSyncCycle(server.transport(), UID);
    expect(await pendingCount()).toBe(0);
  });

  it('keeps an edit made while the push was in flight', async () => {
    await putRow('user_vocabulary', vocab('a1', 'v:taberu', 'learning'));
    server.beforePush = async () => {
      server.beforePush = null;
      await putRow('user_vocabulary', vocab('a1', 'v:taberu', 'known'));
    };
    await runSyncCycle(server.transport(), UID);
    const local = await db.user_vocabulary.get('a1');
    expect(local?.status).toBe('known');
    expect(local?.rev).toBe(1);
    expect(await pendingCount()).toBe(1);

    await runSyncCycle(server.transport(), UID);
    expect(server.table('user_vocabulary').get('a1')).toMatchObject({ status: 'known', rev: 2 });
    expect(await pendingCount()).toBe(0);
  });

  it('pushes tombstones', async () => {
    await putRow('user_vocabulary', vocab('a1', 'v:taberu'));
    await runSyncCycle(server.transport(), UID);
    await softDelete('user_vocabulary', 'a1');
    await runSyncCycle(server.transport(), UID);
    expect(server.table('user_vocabulary').get('a1')?.deleted_at).toBeTruthy();
  });
});

describe('pull', () => {
  it('applies rows from another device and advances the cursor', async () => {
    server.writeFromOtherDevice('user_vocabulary', vocab('b1', 'v:nomu'));
    server.writeFromOtherDevice('user_vocabulary', vocab('b2', 'v:iku'));
    server.writeFromOtherDevice('user_vocabulary', vocab('b3', 'v:miru'));

    const first = await runSyncCycle(server.transport(), UID, { pullPageSize: 2 });
    expect(first.pulled).toBe(3);
    expect(await db.user_vocabulary.count()).toBe(3);

    const second = await runSyncCycle(server.transport(), UID, { pullPageSize: 2 });
    expect(second.pulled).toBe(0); // overlap re-reads are skipped by rev

    server.writeFromOtherDevice('user_vocabulary', { id: 'b2', status: 'known' });
    const third = await runSyncCycle(server.transport(), UID);
    expect(third.pulled).toBe(1);
    expect((await db.user_vocabulary.get('b2'))?.status).toBe('known');
  });

  it('does not overwrite a local edit that is still pending', async () => {
    await putRow('user_vocabulary', vocab('a1', 'v:taberu'));
    await runSyncCycle(server.transport(), UID);
    server.writeFromOtherDevice('user_vocabulary', { id: 'a1', status: 'known' });
    await putRow('user_vocabulary', vocab('a1', 'v:taberu', 'ignored'));

    // Push conflicts (base rev 1, server rev 2): server wins locally, local kept as a conflict.
    const result = await runSyncCycle(server.transport(), UID);
    expect(result.conflicts).toBe(1);
    expect((await db.user_vocabulary.get('a1'))?.status).toBe('known');
    const [conflict] = await listOpenConflicts();
    expect(conflict).toMatchObject({ table: 'user_vocabulary', reason: 'rev_mismatch', rowId: 'a1' });
    expect((conflict!.local as UserVocabularyRow).status).toBe('ignored');
    expect(await pendingCount()).toBe(0);
  });
});

describe('conflicts', () => {
  it('keep_local re-applies the saved version on top of the server rev', async () => {
    await putRow('user_vocabulary', vocab('a1', 'v:taberu'));
    await runSyncCycle(server.transport(), UID);
    server.writeFromOtherDevice('user_vocabulary', { id: 'a1', status: 'known' });
    await putRow('user_vocabulary', vocab('a1', 'v:taberu', 'ignored'));
    await runSyncCycle(server.transport(), UID);

    const [conflict] = await listOpenConflicts();
    await resolveConflict(conflict!.id, 'keep_local');
    await runSyncCycle(server.transport(), UID);
    expect(server.table('user_vocabulary').get('a1')).toMatchObject({ status: 'ignored', rev: 3 });
    expect(await listOpenConflicts()).toHaveLength(0);
  });

  it('review_schedule conflicts notify listeners and queue a recompute instead of saving a conflict', async () => {
    await putRow('review_schedule', schedule('s1', 'v:taberu', 1));
    await runSyncCycle(server.transport(), UID);
    server.writeFromOtherDevice('review_schedule', { id: 's1', memory: { ...schedule('s1', 'v:taberu', 3).memory } });
    await putRow('review_schedule', schedule('s1', 'v:taberu', 2));

    const listener = vi.fn();
    const off = onScheduleConflict(listener);
    await runSyncCycle(server.transport(), UID);
    off();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0]![0]).toEqual([expect.objectContaining({ item_id: 'v:taberu', skill: 'reading' })]);
    expect(await pendingScheduleRecomputes()).toEqual([expect.objectContaining({ item_id: 'v:taberu', skill: 'reading' })]);
    expect((await db.review_schedule.get('s1'))?.memory.reps).toBe(3);
    expect(await listOpenConflicts()).toHaveLength(0);
  });

  it('converges duplicate natural keys created on two devices', async () => {
    server.writeFromOtherDevice('user_preferences', prefs('p-other', 'deep_dive'));
    await putRow('user_preferences', prefs('p-here', 'low_energy'));

    const result = await runSyncCycle(server.transport(), UID);
    expect(result.conflicts).toBe(1);
    const all = await db.user_preferences.toArray();
    expect(all.map((p) => p.id)).toEqual(['p-other']);
    const [conflict] = await listOpenConflicts();
    expect(conflict).toMatchObject({ reason: 'duplicate', rowId: 'p-here' });
  });

  it('identical content on both sides is not reported as a conflict', async () => {
    server.writeFromOtherDevice('user_vocabulary', vocab('v-other', 'v:taberu'));
    await putRow('user_vocabulary', vocab('v-here', 'v:taberu'));
    const result = await runSyncCycle(server.transport(), UID);
    expect(result.conflicts).toBe(0);
    expect((await db.user_vocabulary.toArray()).map((r) => r.id)).toEqual(['v-other']);
  });

  it('append-only rows: edits are rejected and kept, tombstones go through', async () => {
    await putRow('review_events', event('e1'));
    await putRow('review_events', event('e2'));
    await runSyncCycle(server.transport(), UID);

    await putRow('review_events', { ...event('e1'), grade: 'again' as const });
    await softDelete('review_events', 'e2');
    const result = await runSyncCycle(server.transport(), UID);

    expect(result.rejected).toBe(1);
    expect(server.table('review_events').get('e1')?.grade).toBe('good');
    expect(server.table('review_events').get('e2')?.deleted_at).toBeTruthy();
    const [conflict] = await listOpenConflicts();
    expect(conflict).toMatchObject({ reason: 'rejected', rowId: 'e1' });
    expect(await pendingCount()).toBe(0);
  });
});

describe('claim', () => {
  it('re-tags rows created while signed out and pushes them', async () => {
    setCurrentUserId(LOCAL_USER_ID);
    await putRow('user_vocabulary', vocab('a1', 'v:taberu'));
    await putRow('review_events', event('e1'));
    setCurrentUserId(UID);

    const result = await runSyncCycle(server.transport(), UID);
    expect(result.claimed).toBe(2);
    expect((await db.user_vocabulary.get('a1'))?.user_id).toBe(UID);
    expect(server.table('review_events').has('e1')).toBe(true);
    expect(await db.user_vocabulary.where('user_id').equals(LOCAL_USER_ID).count()).toBe(0);
  });

  it('does not duplicate an item the account already has on this device', async () => {
    await putRow('review_schedule', schedule('s-mine', 'v:taberu', 4));
    setCurrentUserId(LOCAL_USER_ID);
    await putRow('review_schedule', schedule('s-local', 'v:taberu', 1));
    setCurrentUserId(UID);

    const claimed = await claimLocalData(UID);
    expect(claimed).toBe(0);
    expect((await db.review_schedule.toArray()).map((r: ReviewScheduleRow) => r.id)).toEqual(['s-mine']);
    expect(await pendingScheduleRecomputes()).toHaveLength(1);
  });

  it('leaves rows of other accounts queued but unsent', async () => {
    setCurrentUserId('someone-else');
    await putRow('user_vocabulary', vocab('x1', 'v:taberu'));
    setCurrentUserId(UID);
    await runSyncCycle(server.transport(), UID);
    expect(server.table('user_vocabulary').size).toBe(0);
    expect(await pendingCount()).toBe(1);
  });
});
