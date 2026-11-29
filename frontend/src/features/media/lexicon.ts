/**
 * Vocabulary lexicon + known-word set for the media feature.
 *
 * The lexicon is read from content/vocabulary.json when that file exists
 * (Workstream B). Until then the glob below matches nothing and the media
 * pages say that coverage can't be estimated. When engine/src/content.ts
 * lands, swap `loadLexicon` to use it.
 */
import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { LexiconEntry } from '@shizen/engine/media/index';
import { db, getCurrentUserId } from '../../services/db';

const sources = import.meta.glob('../../../../content/vocabulary.json', { import: 'default' });

function toEntries(data: unknown): LexiconEntry[] {
  const list = Array.isArray(data)
    ? data
    : data && typeof data === 'object'
      ? ((data as Record<string, unknown>).items ?? (data as Record<string, unknown>).vocabulary)
      : null;
  if (!Array.isArray(list)) return [];
  return list.flatMap((v): LexiconEntry[] => {
    if (!v || typeof v !== 'object') return [];
    const o = v as Record<string, unknown>;
    if (typeof o.id !== 'string' || typeof o.written !== 'string' || typeof o.reading !== 'string') return [];
    return [{
      id: o.id,
      written: o.written,
      reading: o.reading,
      alternates: Array.isArray(o.alternates) ? o.alternates.filter((a): a is string => typeof a === 'string') : undefined,
      pos: typeof o.pos === 'string' ? o.pos : undefined,
      meanings: Array.isArray(o.meanings) ? o.meanings.filter((m): m is string => typeof m === 'string') : undefined,
    }];
  });
}

let cache: Promise<LexiconEntry[]> | null = null;

/** Load the lexicon once (lazy chunk). Resolves to [] when no vocabulary content exists yet. */
export function loadLexicon(): Promise<LexiconEntry[]> {
  cache ??= (async () => {
    const load = Object.values(sources)[0];
    if (!load) return [];
    try { return toEntries(await load()); } catch { return []; }
  })();
  return cache;
}

/** Test hook: replace the lexicon source. */
export function setLexiconForTests(entries: LexiconEntry[] | null) {
  cache = entries ? Promise.resolve(entries) : null;
}

export function useLexicon(): { lexicon: LexiconEntry[]; ready: boolean; byId: Map<string, LexiconEntry> } {
  const [lexicon, setLexicon] = useState<LexiconEntry[] | null>(null);
  useEffect(() => {
    let alive = true;
    void loadLexicon().then((l) => { if (alive) setLexicon(l); });
    return () => { alive = false; };
  }, []);
  const byId = useMemo(() => new Map((lexicon ?? []).map((e) => [e.id, e])), [lexicon]);
  return { lexicon: lexicon ?? [], ready: lexicon !== null, byId };
}

/** Vocabulary ids the learner has marked as known (user_vocabulary.status === 'known'). */
export function useKnownSet(): ReadonlySet<string> {
  const rows = useLiveQuery(
    () => db.user_vocabulary.where('status').equals('known').toArray(),
    [],
  );
  return useMemo(() => {
    const uid = getCurrentUserId();
    return new Set((rows ?? []).filter((r) => r.user_id === uid && !r.deleted_at).map((r) => r.item_id));
  }, [rows]);
}
