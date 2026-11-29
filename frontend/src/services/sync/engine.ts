/**
 * Sync engine: claim local data, push the outbox, pull changes.
 * Protocol: ARCHITECTURE.md "Sync protocol". Transport-agnostic so it can be
 * tested against an in-memory server (see fake-server.ts).
 */
import { SYNC_TABLES, type ReviewScheduleRow, type SyncRow, type SyncTable } from '@shizen/engine';
import { db, LOCAL_USER_ID } from '../db';
import { notifyScheduleConflicts, queueScheduleRecompute, recordConflict, type ScheduleConflict } from './conflicts';
import { APPEND_ONLY_TABLES, findByNaturalKey, fromServer, sameContent } from './rows';
import type { PullCursor, PushResult, ServerRow, SyncTransport } from './types';

export interface SyncOptions {
  /** Rows per sync_push call. */
  pushBatchSize?: number;
  /** Rows per pull request. */
  pullPageSize?: number;
  /**
   * Each pull re-reads this much time before the saved cursor. Covers rows
   * whose transaction committed after a later timestamp was already pulled.
   * Re-applied rows are skipped by rev, so the overlap is harmless.
   */
  pullOverlapMs?: number;
}

export interface SyncCycleResult {
  claimed: number;
  pushed: number;
  pulled: number;
  conflicts: number;
  rejected: number;
  scheduleConflicts: ScheduleConflict[];
}

const DEFAULTS: Required<SyncOptions> = { pushBatchSize: 200, pullPageSize: 500, pullOverlapMs: 120_000 };

const cursorKey = (userId: string, table: SyncTable) => `sync:cursor:${userId}:${table}`;
export const lastSyncedKey = (userId: string) => `sync:lastSyncedAt:${userId}`;

const newResult = (): SyncCycleResult => ({ claimed: 0, pushed: 0, pulled: 0, conflicts: 0, rejected: 0, scheduleConflicts: [] });

const tableOf = (table: SyncTable) => db.table<SyncRow, string>(table);

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

const outboxFor = (table: SyncTable, rowId: string) =>
  db.outbox.where('rowId').equals(rowId).filter((e) => e.table === table);

async function hasPending(table: SyncTable, rowId: string): Promise<boolean> {
  return (await outboxFor(table, rowId).count()) > 0;
}

async function enqueue(table: SyncTable, row: SyncRow): Promise<void> {
  await db.outbox.add({ table, rowId: row.id, baseRev: row.rev, queuedAt: new Date().toISOString() });
}

// ---------------------------------------------------------------------------
// Claim
// ---------------------------------------------------------------------------

/**
 * Re-tag rows created while signed out (user_id 'local') with the signed-in
 * user's id and queue them for push. Safe to call repeatedly.
 * If the user already has a row with the same natural key on this device, the
 * existing row is kept and the local one is saved as a conflict (or, for
 * review_schedule, the pair is queued for recompute: its events are claimed too).
 */
export async function claimLocalData(userId: string, result: SyncCycleResult = newResult()): Promise<number> {
  if (userId === LOCAL_USER_ID) return 0;
  let claimed = 0;
  for (const table of SYNC_TABLES) {
    const t = tableOf(table);
    await db.transaction('rw', [t, db.outbox, db.conflicts, db.schedule_recompute], async () => {
      const rows = await t.where('user_id').equals(LOCAL_USER_ID).toArray();
      for (const row of rows) {
        const mine = { ...row, user_id: userId };
        const existing = await findByNaturalKey(table, mine);
        if (existing) {
          if (table === 'review_schedule') {
            const r = mine as ReviewScheduleRow;
            await queueScheduleRecompute(r.item_id, r.skill);
            result.scheduleConflicts.push({ item_id: r.item_id, skill: r.skill, server: existing as ReviewScheduleRow, local: r });
          } else if (!sameContent(mine, existing)) {
            await recordConflict(table, 'duplicate', mine, existing, 'Created on this device while signed out; you already had this item.');
            result.conflicts++;
          }
          await t.delete(row.id);
          await outboxFor(table, row.id).delete();
          continue;
        }
        await t.put(mine);
        await enqueue(table, mine);
        claimed++;
      }
    });
  }
  result.claimed += claimed;
  return claimed;
}

// ---------------------------------------------------------------------------
// Push
// ---------------------------------------------------------------------------

export async function pushOutbox(
  transport: SyncTransport, userId: string, options: SyncOptions = {}, result: SyncCycleResult = newResult(),
): Promise<SyncCycleResult> {
  const { pushBatchSize } = { ...DEFAULTS, ...options };
  const entries = await db.outbox.toArray();

  // Highest outbox seq per (table, row) at snapshot time. Entries added while a
  // push is in flight have a higher seq and are kept.
  const byTable = new Map<SyncTable, Map<string, number>>();
  for (const e of entries) {
    const rows = byTable.get(e.table) ?? new Map<string, number>();
    rows.set(e.rowId, Math.max(rows.get(e.rowId) ?? 0, e.seq ?? 0));
    byTable.set(e.table, rows);
  }

  for (const table of SYNC_TABLES) {
    const snapshot = byTable.get(table);
    if (!snapshot) continue;
    const ids = [...snapshot.keys()];
    const rows = await tableOf(table).bulkGet(ids);
    const sendable: SyncRow[] = [];
    for (const [i, row] of rows.entries()) {
      const id = ids[i]!;
      if (!row) await outboxFor(table, id).delete(); // row vanished locally: nothing to send
      else if (row.user_id === userId) sendable.push(row);
      // Rows owned by 'local' or another account stay queued until that account syncs.
    }
    for (const batch of chunk(sendable, pushBatchSize)) {
      const response = await transport.push(table, batch);
      await applyPushResult(table, batch, response, snapshot, result);
    }
  }
  return result;
}

async function applyPushResult(
  table: SyncTable, sent: SyncRow[], response: PushResult, snapshot: Map<string, number>, result: SyncCycleResult,
): Promise<void> {
  const t = tableOf(table);
  const sentIds = new Set(sent.map((r) => r.id));
  await db.transaction('rw', [t, db.outbox, db.conflicts, db.schedule_recompute], async () => {
    const dropSnapshot = (rowId: string) =>
      outboxFor(table, rowId).filter((e) => (e.seq ?? 0) <= (snapshot.get(rowId) ?? 0)).delete();
    const dropAll = (rowId: string) => outboxFor(table, rowId).delete();

    for (const raw of response.accepted) {
      const server = fromServer(table, raw);
      if (!sentIds.has(server.id)) continue;
      const newer = await outboxFor(table, server.id).filter((e) => (e.seq ?? 0) > (snapshot.get(server.id) ?? 0)).count();
      const local = await t.get(server.id);
      if (newer > 0 && local) {
        // Edited again while the push was in flight: keep the new content, adopt the new base rev.
        await t.put({ ...local, rev: server.rev, created_at: server.created_at });
      } else {
        await t.put(server);
      }
      await dropSnapshot(server.id);
      result.pushed++;
    }

    for (const conflict of response.conflicts) {
      const server = fromServer(table, conflict.server);
      const localId = conflict.id;
      const local = await t.get(localId);
      if (!local) { await dropAll(localId); continue; }

      if (conflict.reason === 'duplicate') {
        // Same logical row created under two ids: converge on the server's id.
        await t.delete(localId);
        await dropAll(localId);
        await t.put(server);
        await handleLostLocal(table, local, server, 'duplicate', result);
        continue;
      }

      // rev_mismatch
      if (APPEND_ONLY_TABLES.has(table)) {
        if (local.deleted_at && !server.deleted_at) {
          // Our tombstone is the only legal change: retry it on top of the server rev.
          await t.put({ ...server, deleted_at: local.deleted_at });
          await dropAll(localId);
          await enqueue(table, { ...server, deleted_at: local.deleted_at });
        } else {
          await t.put(server);
          await dropAll(localId);
        }
        continue;
      }
      await t.put(server);
      await dropAll(localId);
      await handleLostLocal(table, local, server, 'rev_mismatch', result);
    }

    for (const error of response.errors) {
      if (!error.id || !sentIds.has(error.id)) continue;
      const local = await t.get(error.id);
      await dropAll(error.id);
      if (!local) continue;
      await recordConflict(table, 'rejected', local, null, `${error.code}: ${error.message}`);
      result.rejected++;
    }
  });
}

/** The local version lost to `server`. Save it, or queue a schedule rebuild. */
async function handleLostLocal(
  table: SyncTable, local: SyncRow, server: SyncRow, reason: 'rev_mismatch' | 'duplicate', result: SyncCycleResult,
): Promise<void> {
  if (table === 'review_schedule') {
    const s = server as ReviewScheduleRow;
    await queueScheduleRecompute(s.item_id, s.skill);
    result.scheduleConflicts.push({ item_id: s.item_id, skill: s.skill, server: s, local: local as ReviewScheduleRow });
    return;
  }
  if (sameContent(local, server)) return; // e.g. a retried push whose first response was lost
  await recordConflict(table, reason, local, server,
    reason === 'duplicate' ? 'Created on two devices.' : 'Changed on another device.');
  result.conflicts++;
}

// ---------------------------------------------------------------------------
// Pull
// ---------------------------------------------------------------------------

function laterCursor(a: PullCursor | null, b: PullCursor): PullCursor {
  if (!a) return b;
  const ta = Date.parse(a.updatedAt);
  const tb = Date.parse(b.updatedAt);
  if (tb !== ta) return tb > ta ? b : a;
  if (b.updatedAt !== a.updatedAt) return b.updatedAt > a.updatedAt ? b : a; // sub-millisecond precision
  return b.id > a.id ? b : a;
}

export async function pullTable(
  transport: SyncTransport, userId: string, table: SyncTable, options: SyncOptions = {}, result: SyncCycleResult = newResult(),
): Promise<number> {
  const { pullPageSize, pullOverlapMs } = { ...DEFAULTS, ...options };
  const key = cursorKey(userId, table);
  const saved = ((await db.meta.get(key))?.value as PullCursor | undefined) ?? null;
  let since = saved ? new Date(Date.parse(saved.updatedAt) - pullOverlapMs).toISOString() : null;
  let after: PullCursor | null = null;
  let best = saved;
  let applied = 0;

  for (;;) {
    const page = await transport.pull({ table, after, since, limit: pullPageSize });
    if (page.length > 0) {
      applied += await applyPulled(table, page);
      const tail = page[page.length - 1]!;
      after = { updatedAt: String(tail.updated_at), id: String(tail.id) };
      best = laterCursor(best, after);
      since = null;
    }
    if (page.length < pullPageSize) break;
  }
  if (best && best !== saved) await db.meta.put({ key, value: best });
  result.pulled += applied;
  return applied;
}

async function applyPulled(table: SyncTable, rows: ServerRow[]): Promise<number> {
  const t = tableOf(table);
  let applied = 0;
  await db.transaction('rw', [t, db.outbox], async () => {
    for (const raw of rows) {
      const server = fromServer(table, raw);
      // A local edit is waiting to be pushed: the next push resolves it against this version.
      if (await hasPending(table, server.id)) continue;
      const local = await t.get(server.id);
      if (local && local.rev >= server.rev) continue;
      const twin = await findByNaturalKey(table, server);
      if (twin) {
        if (await hasPending(table, twin.id)) continue;
        await t.delete(twin.id);
      }
      await t.put(server);
      applied++;
    }
  });
  return applied;
}

// ---------------------------------------------------------------------------
// Full cycle
// ---------------------------------------------------------------------------

export async function runSyncCycle(transport: SyncTransport, userId: string, options: SyncOptions = {}): Promise<SyncCycleResult> {
  const result = newResult();
  await claimLocalData(userId, result);
  await pushOutbox(transport, userId, options, result);
  for (const table of SYNC_TABLES) await pullTable(transport, userId, table, options, result);
  await db.meta.put({ key: lastSyncedKey(userId), value: new Date().toISOString() });
  await notifyScheduleConflicts(result.scheduleConflicts);
  return result;
}

/** Number of distinct rows waiting to be pushed. */
export async function pendingCount(): Promise<number> {
  const keys = await db.outbox.orderBy('rowId').uniqueKeys();
  return keys.length;
}

