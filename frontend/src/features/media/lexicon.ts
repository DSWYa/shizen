/**
 * Vocabulary lexicon + known-word set for the media feature.
 *
 * The lexicon comes from the bundled curriculum (`@shizen/engine/content`),
 * loaded lazily so the media pages don't pull it into the main chunk.
 * (An earlier version used import.meta.glob on content/vocabulary.json, which
 * matched nothing in the CI build, so production imports were never linked.)
 */
import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { LexiconEntry } from '@shizen/engine/media/index';
import type { VocabularyItem } from '@shizen/engine';
import { db, getCurrentUserId } from '../../services/db';

export function toLexicon(vocab: Iterable<VocabularyItem>): LexiconEntry[] {
  return [...vocab].map((v) => ({
    id: v.id,
    written: v.written,
    reading: v.reading,
    alternates: v.alternates,
    pos: v.pos,
    meanings: v.meanings,
  }));
}

let cache: Promise<LexiconEntry[]> | null = null;

/** Load the lexicon once (lazy chunk). */
export function loadLexicon(): Promise<LexiconEntry[]> {
  cache ??= (async () => {
    const { content } = await import('@shizen/engine/content');
    return toLexicon(content.vocab.values());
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
