import { beforeEach, describe, expect, it } from 'vitest';
import { db, LOCAL_USER_ID, putRow, setCurrentUserId } from './db';
import { BackupError, exportAll, importAll, parseBackup } from './backup';

const vocab = (id: string, item_id: string, status: 'learning' | 'known' = 'learning') => ({
  id, item_id, status, intent_override: null, first_seen_at: null, media_encounters: 0, notes: null,
});

beforeEach(async () => {
  await db.delete();
  await db.open();
  setCurrentUserId(LOCAL_USER_ID);
});

describe('backup', () => {
  it('round-trips every table', async () => {
    await putRow('user_vocabulary', vocab('a1', 'v:taberu'));
    await putRow('learning_goals', { id: 'g1', milestone_id: 'm:order-food', status: 'active', target_date: null });
    await putRow('lessons', { id: 'l1', mode: 'normal', lesson_template_id: null, started_at: '2026-11-29T09:00:00.000Z', completed_at: null, summary: { newItems: ['v:taberu'], reviewedItems: [] } });
    const before = {
      vocab: await db.user_vocabulary.toArray(),
      goals: await db.learning_goals.toArray(),
      lessons: await db.lessons.toArray(),
    };

    const blob = await exportAll();
    const parsed = parseBackup(await blob.text());
    expect(parsed.schemaVersion).toBe(db.verno);
    expect(parsed.tables.user_vocabulary).toHaveLength(1);

    await db.delete();
    await db.open();
    const report = await importAll(blob);

    expect(report.inserted).toBe(3);
    expect(await db.user_vocabulary.toArray()).toEqual(before.vocab);
    expect(await db.learning_goals.toArray()).toEqual(before.goals);
    expect(await db.lessons.toArray()).toEqual(before.lessons);
    expect(await db.outbox.count()).toBe(3); // queued so a restore also reaches the server
  });

  it('never overwrites a newer local row', async () => {
    await putRow('user_vocabulary', vocab('a1', 'v:taberu', 'learning'));
    const blob = await exportAll();
    await new Promise((r) => setTimeout(r, 5));
    await putRow('user_vocabulary', vocab('a1', 'v:taberu', 'known'));

    const report = await importAll(blob);
    expect(report.skipped).toBe(1);
    expect((await db.user_vocabulary.get('a1'))?.status).toBe('known');
  });

  it('replaces an older natural-key twin with the newer imported row', async () => {
    await putRow('user_vocabulary', vocab('old', 'v:taberu', 'learning'));
    await db.user_vocabulary.update('old', { updated_at: '2020-01-01T00:00:00.000Z' });
    const file = {
      format: 'shizen-backup', version: 1, schemaVersion: 1, exportedAt: '', userId: 'x',
      tables: { user_vocabulary: [{ ...vocab('new', 'v:taberu', 'known'), user_id: 'x', created_at: '2026-01-01T00:00:00.000Z', updated_at: '2026-01-01T00:00:00.000Z', rev: 2, deleted_at: null }] },
    };
    await importAll(new Blob([JSON.stringify(file)]));
    const rows = await db.user_vocabulary.toArray();
    expect(rows.map((r) => [r.id, r.status, r.user_id])).toEqual([['new', 'known', LOCAL_USER_ID]]);
  });

  it('rejects files that are not valid backups, leaving data untouched', async () => {
    await putRow('user_vocabulary', vocab('a1', 'v:taberu'));
    await expect(importAll(new Blob(['not json']))).rejects.toBeInstanceOf(BackupError);
    await expect(importAll(new Blob([JSON.stringify({ format: 'other' })]))).rejects.toThrow(/not a SHIZEN backup/);
    await expect(importAll(new Blob([JSON.stringify({ format: 'shizen-backup', version: 1, schemaVersion: 99, tables: {} })])))
      .rejects.toThrow(/newer data format/);
    await expect(importAll(new Blob([JSON.stringify({ format: 'shizen-backup', version: 1, schemaVersion: 1, tables: { lessons: [{ id: 'x' }] } })])))
      .rejects.toThrow(/lessons\[0\]/);
    expect(await db.user_vocabulary.count()).toBe(1);
  });
});
