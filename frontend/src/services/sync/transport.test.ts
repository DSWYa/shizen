import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SyncRow } from '@shizen/engine';
import { createSupabaseTransport } from './transport';
import { SyncTransportError } from './types';

function mockClient(result: { data: unknown; error: unknown }) {
  const calls: [string, unknown[]][] = [];
  const builder: Record<string, unknown> = {};
  for (const name of ['select', 'or', 'gte', 'order', 'limit']) {
    builder[name] = (...args: unknown[]) => { calls.push([name, args]); return builder; };
  }
  builder.then = (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve);
  const client = {
    rpc: vi.fn(async () => result),
    from: vi.fn(() => builder),
  };
  return { client: client as unknown as SupabaseClient, raw: client, calls };
}

describe('createSupabaseTransport', () => {
  it('pushes through the sync_push RPC', async () => {
    const { client, raw } = mockClient({ data: { accepted: [{ id: 'a', rev: 1, updated_at: 'x' }], conflicts: [], errors: [] }, error: null });
    const rows = [{ id: 'a', rev: 0 }] as unknown as SyncRow[];
    const result = await createSupabaseTransport(client).push('lessons', rows);
    expect(raw.rpc).toHaveBeenCalledWith('sync_push', { p_table: 'lessons', p_rows: rows });
    expect(result.accepted).toHaveLength(1);
    expect(result.errors).toEqual([]);
  });

  it('pulls with a keyset filter ordered by (updated_at, id)', async () => {
    const { client, raw, calls } = mockClient({ data: [], error: null });
    await createSupabaseTransport(client).pull({
      table: 'media', after: { updatedAt: '2026-11-29T10:00:00.123456+00:00', id: 'abc' }, since: null, limit: 50,
    });
    expect(raw.from).toHaveBeenCalledWith('media');
    expect(calls).toContainEqual(['or', ['updated_at.gt."2026-11-29T10:00:00.123456+00:00",and(updated_at.eq."2026-11-29T10:00:00.123456+00:00",id.gt.abc)']]);
    expect(calls).toContainEqual(['order', ['updated_at', { ascending: true }]]);
    expect(calls).toContainEqual(['order', ['id', { ascending: true }]]);
    expect(calls).toContainEqual(['limit', [50]]);
  });

  it('uses gte(since) for the first page', async () => {
    const { client, calls } = mockClient({ data: [], error: null });
    await createSupabaseTransport(client).pull({ table: 'media', after: null, since: '2026-11-29T09:58:00.000Z', limit: 10 });
    expect(calls).toContainEqual(['gte', ['updated_at', '2026-11-29T09:58:00.000Z']]);
  });

  it('turns network failures into a friendly retryable error', async () => {
    const { client } = mockClient({ data: null, error: { message: 'TypeError: Failed to fetch' } });
    const err = await createSupabaseTransport(client).push('lessons', []).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(SyncTransportError);
    expect((err as SyncTransportError).retryable).toBe(true);
    expect((err as Error).message).toMatch(/safe on this device/);
  });
});
