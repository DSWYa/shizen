import { cx } from './cx';

export type SyncState = 'local_only' | 'synced' | 'syncing' | 'pending' | 'offline' | 'error';

export interface SyncStatusProps {
  state: SyncState;
  /** Local changes not yet pushed to the server. */
  pendingCount?: number;
  /** ISO timestamp of the last successful sync. */
  lastSyncedAt?: string | null;
  /** Short error text, shown when state === 'error'. */
  error?: string;
  /** Compact = dot + short text (for bars); full adds a second line. */
  compact?: boolean;
  className?: string;
}

const COPY: Record<SyncState, { label: string; dot: string }> = {
  local_only: { label: 'Saved on this device', dot: 'bg-washi-400' },
  synced: { label: 'Synced', dot: 'bg-wakatake-500' },
  syncing: { label: 'Syncing…', dot: 'bg-fuji-400 animate-pulse' },
  pending: { label: 'Changes waiting to sync', dot: 'bg-kohaku-500' },
  offline: { label: 'Offline, saved on this device', dot: 'bg-kohaku-500' },
  error: { label: 'Sync failed', dot: 'bg-beni-500' },
};

function relative(iso: string, now = Date.now()): string {
  const mins = Math.round((now - new Date(iso).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(iso).toLocaleDateString();
}

/** Purely presentational; the sync service supplies the props. */
export function SyncStatusIndicator({ state, pendingCount = 0, lastSyncedAt, error, compact = false, className }: SyncStatusProps) {
  const c = COPY[state];
  const detail =
    state === 'error' ? error
      : state === 'local_only' ? (pendingCount > 0 ? `${pendingCount} change${pendingCount === 1 ? '' : 's'} not backed up yet. Sign in to sync.` : 'Sign in to sync between devices.')
        : pendingCount > 0 ? `${pendingCount} change${pendingCount === 1 ? '' : 's'} to upload`
          : lastSyncedAt ? `Last synced ${relative(lastSyncedAt)}` : undefined;

  return (
    <div role="status" aria-live="polite" className={cx('flex min-w-0 items-start gap-2 text-xs', className)}>
      <span aria-hidden="true" className={cx('mt-1 size-2 shrink-0 rounded-full', c.dot)} />
      <span className="min-w-0">
        <span className="block text-washi-300">{c.label}</span>
        {!compact && detail && <span className="mt-0.5 block text-washi-500">{detail}</span>}
      </span>
    </div>
  );
}
