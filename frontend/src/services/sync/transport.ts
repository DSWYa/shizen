import type { SupabaseClient } from '@supabase/supabase-js';
import type { SyncRow, SyncTable } from '@shizen/engine';
import { SyncTransportError, type PullRequest, type PushResult, type ServerRow, type SyncTransport } from './types';

interface ErrorLike { message?: string; code?: string; status?: number }

function describe(error: ErrorLike): SyncTransportError {
  const message = error.message ?? 'Unknown error';
  // Network failures (offline, paused project, DNS) surface as fetch errors.
  if (/fetch|network|Failed to fetch|Load failed/i.test(message)) {
    return new SyncTransportError("Couldn't reach the sync server. Your changes are safe on this device and will sync later.");
  }
  if (error.code === 'PGRST301' || error.status === 401 || /JWT|not authenticated|signed-in user/i.test(message)) {
    return new SyncTransportError('Your session has expired. Sign in again to sync.', false);
  }
  return new SyncTransportError(message);
}

/** Quote a value for a PostgREST logic tree (or=(...)). */
const q = (value: string) => `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/** SyncTransport over supabase-js: `sync_push` RPC for writes, table selects for pulls (RLS-scoped). */
export function createSupabaseTransport(client: SupabaseClient): SyncTransport {
  return {
    async push(table: SyncTable, rows: SyncRow[]): Promise<PushResult> {
      const { data, error } = await client.rpc('sync_push', { p_table: table, p_rows: rows });
      if (error) throw describe(error);
      const result = data as Partial<PushResult> | null;
      return { accepted: result?.accepted ?? [], conflicts: result?.conflicts ?? [], errors: result?.errors ?? [] };
    },

    async pull({ table, after, since, limit }: PullRequest): Promise<ServerRow[]> {
      let query = client.from(table).select('*');
      if (after) {
        query = query.or(`updated_at.gt.${q(after.updatedAt)},and(updated_at.eq.${q(after.updatedAt)},id.gt.${after.id})`);
      } else if (since) {
        query = query.gte('updated_at', since);
      }
      const { data, error } = await query
        .order('updated_at', { ascending: true })
        .order('id', { ascending: true })
        .limit(limit);
      if (error) throw describe(error);
      return (data ?? []) as ServerRow[];
    },
  };
}
