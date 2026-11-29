import type { UserPreferencesRow } from '@shizen/engine';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect } from 'react';
import { db, putRow } from '../services/db';

type Editable = Omit<UserPreferencesRow, 'id' | 'user_id' | 'created_at' | 'updated_at' | 'rev' | 'deleted_at'>;

export const DEFAULT_PREFERENCES: Editable = {
  daily_mode: 'normal',
  interests: [],
  immersion_level: 0,
  show_romaji: false,
  priority_weights: null,
  script_thresholds: null,
  desired_retention: 0.9,
};

/** The single live preferences row (oldest non-deleted), or undefined if none exists. */
export async function readPreferences(): Promise<UserPreferencesRow | undefined> {
  const rows = await db.user_preferences.toArray();
  return rows.filter((r) => !r.deleted_at).sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
}

let creating: Promise<UserPreferencesRow> | null = null;

/** Return the preferences row, creating the default one if missing. Safe to call concurrently. */
export async function ensurePreferences(): Promise<UserPreferencesRow> {
  const existing = await readPreferences();
  if (existing) return existing;
  creating ??= db
    .transaction('rw', db.user_preferences, db.outbox, async () => {
      const again = await readPreferences();
      return again ?? putRow('user_preferences', { id: crypto.randomUUID(), ...DEFAULT_PREFERENCES });
    })
    .finally(() => { creating = null; });
  return creating;
}

export async function updatePreferences(patch: Partial<Editable>): Promise<UserPreferencesRow> {
  const row = await ensurePreferences();
  return putRow('user_preferences', { ...row, ...patch });
}

/**
 * Live preferences. `prefs` is undefined while loading. Pass `ensure` to create
 * the default row on mount (Settings does; read-only screens don't need to).
 */
export function usePreferences({ ensure = false }: { ensure?: boolean } = {}) {
  const row = useLiveQuery(async () => (await readPreferences()) ?? null, []);
  useEffect(() => {
    if (ensure) void ensurePreferences();
  }, [ensure]);
  const update = useCallback((patch: Partial<Editable>) => updatePreferences(patch), []);
  return { prefs: row ?? undefined, loading: row === undefined, exists: Boolean(row), update };
}
