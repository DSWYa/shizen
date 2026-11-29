/**
 * In-memory stand-in for the Supabase backend, implementing the same contract
 * as `sync_push` and RLS-scoped pulls. Test-only (imported by *.test.ts).
 */
import type { SyncRow, SyncTable } from '@shizen/engine';
import { APPEND_ONLY_TABLES, NATURAL_KEYS } from './rows';
import type { PullRequest, PushResult, ServerRow, SyncTransport } from './types';

export class FakeServer {
  readonly tables = new Map<SyncTable, Map<string, ServerRow>>();
  private tick = 0;
  pushCalls = 0;
  pullCalls = 0;
  /** Set to make every request fail (network down / project paused). */
  offline = false;
  /** Called before each push is processed (simulate concurrent local edits). */
  beforePush: ((table: SyncTable, rows: SyncRow[]) => Promise<void> | void) | null = null;

  readonly userId: string;
  constructor(userId: string) { this.userId = userId; }

  /** Postgres-style timestamp with microseconds, strictly increasing. */
  private now(): string {
    this.tick++;
    const ms = Date.UTC(2026, 10, 29, 10, 0, 0) + Math.floor(this.tick / 1000);
    const micro = String(this.tick % 1000).padStart(3, '0');
    return `${new Date(ms).toISOString().slice(0, 23)}${micro}+00:00`;
  }

  table(name: SyncTable): Map<string, ServerRow> {
    let t = this.tables.get(name);
    if (!t) { t = new Map(); this.tables.set(name, t); }
    return t;
  }

  /** Write as if from another device (server assigns rev/updated_at). */
  writeFromOtherDevice(name: SyncTable, row: Record<string, unknown> & { id: string }): ServerRow {
    const t = this.table(name);
    const prev = t.get(row.id);
    const next = {
      ...prev, ...row, user_id: this.userId,
      created_at: (prev?.created_at as string | undefined) ?? (row.created_at as string | undefined) ?? this.now(),
      updated_at: this.now(),
      rev: (prev?.rev ?? 0) + 1,
    } as ServerRow;
    t.set(row.id, next);
    return structuredClone(next);
  }

  private naturalTwin(name: SyncTable, row: Record<string, unknown>): ServerRow | undefined {
    const key = NATURAL_KEYS[name];
    if (!key) return undefined;
    const probe: Record<string, unknown> = { ...row, user_id: this.userId };
    return [...this.table(name).values()].find((r) => r.id !== row.id && key.every((k) => r[k] === probe[k]));
  }

  private push(name: SyncTable, rows: SyncRow[]): PushResult {
    const t = this.table(name);
    const result: PushResult = { accepted: [], conflicts: [], errors: [] };
    for (const input of rows) {
      const row = structuredClone(input) as unknown as Record<string, unknown> & { id: string; rev: number };
      const base = row.rev ?? 0;
      const server = t.get(row.id);
      if (!server) {
        const twin = this.naturalTwin(name, row);
        if (twin) { result.conflicts.push({ id: row.id, reason: 'duplicate', server: structuredClone(twin) }); continue; }
        const created = { ...row, user_id: this.userId, created_at: row.created_at ?? this.now(), updated_at: this.now(), rev: 1 } as ServerRow;
        t.set(row.id, created);
        result.accepted.push(structuredClone(created));
      } else if (server.rev === base) {
        if (APPEND_ONLY_TABLES.has(name)) {
          const ignore = new Set(['deleted_at', 'updated_at', 'rev', 'created_at', 'user_id']);
          const strip = (r: Record<string, unknown>) =>
            JSON.stringify(Object.keys(r).filter((k) => !ignore.has(k)).sort().map((k) => [k, r[k]]));
          if (strip(row) !== strip(server)) {
            result.errors.push({ id: row.id, code: '42501', message: `${name} is append-only: only deleted_at may be set` });
            continue;
          }
        }
        const updated = { ...server, ...row, id: server.id, user_id: this.userId, created_at: server.created_at, updated_at: this.now(), rev: server.rev + 1 } as ServerRow;
        t.set(row.id, updated);
        result.accepted.push(structuredClone(updated));
      } else {
        result.conflicts.push({ id: row.id, reason: 'rev_mismatch', server: structuredClone(server) });
      }
    }
    return result;
  }

  private pull({ table, after, since, limit }: PullRequest): ServerRow[] {
    const rows = [...this.table(table).values()]
      .sort((a, b) => (a.updated_at < b.updated_at ? -1 : a.updated_at > b.updated_at ? 1 : a.id < b.id ? -1 : 1))
      .filter((r) => {
        if (after) return r.updated_at > after.updatedAt || (r.updated_at === after.updatedAt && r.id > after.id);
        if (since) return Date.parse(r.updated_at) >= Date.parse(since);
        return true;
      });
    return structuredClone(rows.slice(0, limit));
  }

  transport(): SyncTransport {
    return {
      push: async (table, rows) => {
        this.pushCalls++;
        if (this.offline) throw new Error('Failed to fetch');
        if (this.beforePush) await this.beforePush(table, rows);
        return this.push(table, rows);
      },
      pull: async (request) => {
        this.pullCalls++;
        if (this.offline) throw new Error('Failed to fetch');
        return this.pull(request);
      },
    };
  }
}
