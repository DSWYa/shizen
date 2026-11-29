/**
 * Sync controller: when to sync, and the status the UI shows.
 *
 * Triggers: sign-in (services/auth calls setSyncUser), the `online` event,
 * the tab becoming visible, every minute while visible, shortly after local
 * writes, and `syncNow()` (manual).
 *
 * Call `startSync()` once at app start-up (idempotent; `useSyncStatus` and
 * `useAuth` also call it).
 */
import { useEffect, useSyncExternalStore } from 'react';
import { liveQuery } from 'dexie';
import { db } from '../db';
import { isSupabaseConfigured, supabase } from '../supabase';
import { lastSyncedKey, pendingCount, runSyncCycle, type SyncCycleResult, type SyncOptions } from './engine';
import { createSupabaseTransport } from './transport';
import type { SyncTransport } from './types';

export type SyncState = 'local-only' | 'idle' | 'syncing' | 'offline' | 'error';

export interface SyncStatus {
  state: SyncState;
  /** Distinct rows changed on this device and not yet on the server. */
  pending: number;
  lastSyncedAt: string | null;
  error: string | null;
}

const INTERVAL_MS = 60_000;
const AFTER_WRITE_DELAY_MS = 4_000;

let transport: SyncTransport | null = supabase ? createSupabaseTransport(supabase) : null;
let options: SyncOptions = {};
let userId: string | null = null;
let inflight: Promise<SyncCycleResult | null> | null = null;
let lastError: string | null = null;

let status: SyncStatus = { state: 'local-only', pending: 0, lastSyncedAt: null, error: null };
const listeners = new Set<() => void>();

function isOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

function setStatus(patch: Partial<SyncStatus>): void {
  const next = { ...status, ...patch };
  if (next.state !== status.state || next.pending !== status.pending
    || next.lastSyncedAt !== status.lastSyncedAt || next.error !== status.error) {
    status = next;
    for (const l of listeners) l();
  }
}

function restingState(): SyncState {
  if (!transport || !userId) return 'local-only';
  if (!isOnline()) return 'offline';
  return lastError ? 'error' : 'idle';
}

export function getSyncStatus(): SyncStatus {
  return status;
}

export function subscribeSyncStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Run a sync cycle now. Resolves to null when sync is unavailable (local-only/offline). */
export function syncNow(): Promise<SyncCycleResult | null> {
  if (inflight) return inflight;
  const t = transport;
  const uid = userId;
  if (!t || !uid) { setStatus({ state: 'local-only', error: null }); return Promise.resolve(null); }
  if (!isOnline()) { setStatus({ state: 'offline' }); return Promise.resolve(null); }

  setStatus({ state: 'syncing' });
  inflight = (async () => {
    try {
      const result = await runSyncCycle(t, uid, options);
      lastError = null;
      setStatus({ lastSyncedAt: new Date().toISOString(), error: null });
      return result;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      setStatus({ error: lastError });
      throw error;
    } finally {
      inflight = null;
      setStatus({ state: restingState(), pending: await pendingCount().catch(() => status.pending) });
    }
  })();
  return inflight;
}

/** Fire-and-forget sync for automatic triggers (errors are reflected in status). */
function syncInBackground(): void {
  syncNow().catch(() => { /* surfaced through status.error */ });
}

/** Set by services/auth on sign-in / sign-out. Starts a sync when a user signs in. */
export function setSyncUser(id: string | null): void {
  if (id === userId) return;
  userId = id;
  lastError = null;
  if (!id) { setStatus({ state: 'local-only', error: null, lastSyncedAt: null }); return; }
  void db.meta.get(lastSyncedKey(id)).then((m) => {
    if (userId === id) setStatus({ lastSyncedAt: (m?.value as string | undefined) ?? null });
  }).catch(() => undefined);
  syncInBackground();
}

/** Test/advanced hook: replace the transport (e.g. a fake server). */
export function configureSync(next: { transport?: SyncTransport | null; options?: SyncOptions }): void {
  if (next.transport !== undefined) transport = next.transport;
  if (next.options) options = next.options;
  setStatus({ state: restingState() });
}

let started = false;
let afterWriteTimer: ReturnType<typeof setTimeout> | null = null;

/** Install sync triggers. Idempotent; a no-op outside the browser. */
export function startSync(): void {
  if (started || typeof window === 'undefined') return;
  started = true;

  liveQuery(() => pendingCount()).subscribe({
    next: (pending) => setStatus({ pending }),
    error: () => undefined,
  });

  if (!isSupabaseConfigured && !transport) return;

  window.addEventListener('online', () => { setStatus({ state: restingState() }); syncInBackground(); });
  window.addEventListener('offline', () => setStatus({ state: restingState() }));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncInBackground();
  });
  setInterval(() => {
    if (document.visibilityState === 'visible' && userId) syncInBackground();
  }, INTERVAL_MS);

  db.outbox.hook('creating', () => {
    if (!userId || inflight) return; // writes during a cycle are picked up by the next trigger
    if (afterWriteTimer) clearTimeout(afterWriteTimer);
    afterWriteTimer = setTimeout(() => { afterWriteTimer = null; syncInBackground(); }, AFTER_WRITE_DELAY_MS);
  });
}

/** React hook: current sync status. */
export function useSyncStatus(): SyncStatus {
  useEffect(() => { startSync(); }, []);
  return useSyncExternalStore(subscribeSyncStatus, getSyncStatus, getSyncStatus);
}

export { claimLocalData, pendingCount, runSyncCycle } from './engine';
export type { SyncCycleResult, SyncOptions } from './engine';
export {
  listOpenConflicts, markScheduleRecomputed, onScheduleConflict, pendingScheduleRecomputes, resolveConflict,
} from './conflicts';
export type { ScheduleConflict } from './conflicts';
export type { SyncTransport } from './types';
