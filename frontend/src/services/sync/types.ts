import type { SyncRow, SyncTable } from '@shizen/engine';

/** A raw row as returned by Postgres/PostgREST (timestamps not yet normalised). */
export type ServerRow = Record<string, unknown> & { id: string; rev: number; updated_at: string };

export interface PushConflict {
  id: string;
  reason: 'rev_mismatch' | 'duplicate';
  server: ServerRow;
}

export interface PushError {
  id: string | null;
  code: string;
  message: string;
}

/** Result of the `sync_push` RPC (see backend/supabase/migrations/*_sync_rpc.sql). */
export interface PushResult {
  accepted: ServerRow[];
  conflicts: PushConflict[];
  errors: PushError[];
}

/** Keyset position in a table, ordered by (updated_at, id). `updatedAt` is the raw server string. */
export interface PullCursor {
  updatedAt: string;
  id: string;
}

export interface PullRequest {
  table: SyncTable;
  /** Return rows strictly after this position. Takes precedence over `since`. */
  after: PullCursor | null;
  /** Return rows with updated_at >= since (ISO). Used for the first page. */
  since: string | null;
  limit: number;
}

/** What the sync engine needs from the backend. Supabase in production, a fake in tests. */
export interface SyncTransport {
  push(table: SyncTable, rows: SyncRow[]): Promise<PushResult>;
  pull(request: PullRequest): Promise<ServerRow[]>;
}

/** Thrown by transports for request-level failures (network, auth, paused project). */
export class SyncTransportError extends Error {
  readonly retryable: boolean;
  constructor(message: string, retryable = true) {
    super(message);
    this.name = 'SyncTransportError';
    this.retryable = retryable;
  }
}
