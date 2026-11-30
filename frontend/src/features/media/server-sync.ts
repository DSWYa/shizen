/**
 * Keep the library in step with the learner's media server: every episode the
 * server offers becomes a media item without anyone choosing files.
 *
 * - An episode already linked (local_key "server:<id>") is left alone.
 * - An episode imported by hand earlier is recognised by its first line times
 *   and linked to the server, keeping its progress.
 * - Anything else is imported from the server's bundle.
 *
 * Sync runs first so an episode another device just imported isn't imported twice;
 * if two devices still race, the later duplicate is removed.
 */
import type { MediaRow, MediaSegmentRow, MediaType } from '@shizen/engine';
import { db, getCurrentUserId, putRow, softDelete } from '../../services/db';
import { fetchServerLibrary, SERVER_KEY_PREFIX, serverEpisodeId, type ServerEpisode } from '../../services/media-server';
import { syncNow } from '../../services/sync';
import { prepareImport, saveImport } from './import';
import { loadLexicon } from './lexicon';

const MEDIA_TYPES: readonly MediaType[] = ['anime', 'tv', 'movie', 'youtube', 'podcast', 'other'];

export interface ServerSyncResult {
  imported: string[];
  linked: string[];
  removedDuplicates: number;
  failed: { title: string; reason: string }[];
}

/**
 * Which existing item (if any) is this episode? At least 6 of the server's first
 * line start times must appear among the item's line start times; the in-app
 * importer can drop a credit line or two, so an exact match isn't required.
 */
export function matchByFingerprint(
  episode: Pick<ServerEpisode, 'fingerprint'>,
  candidates: readonly { id: string; starts: ReadonlySet<number> }[],
): string | null {
  const fp = episode.fingerprint;
  if (fp.length < 3) return null;
  const need = Math.min(6, fp.length);
  let best: { id: string; hits: number } | null = null;
  for (const c of candidates) {
    const hits = fp.filter((ms) => c.starts.has(ms)).length;
    if (hits >= need && (!best || hits > best.hits)) best = { id: c.id, hits };
  }
  return best?.id ?? null;
}

/** Duplicates of one server episode: keep the oldest item, return the rest. */
export function duplicatesToRemove(media: readonly Pick<MediaRow, 'id' | 'local_key' | 'created_at'>[]): string[] {
  const groups = new Map<string, Pick<MediaRow, 'id' | 'created_at'>[]>();
  for (const m of media) {
    if (!serverEpisodeId(m.local_key)) continue;
    groups.set(m.local_key!, [...(groups.get(m.local_key!) ?? []), m]);
  }
  const out: string[] = [];
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    list.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
    out.push(...list.slice(1).map((m) => m.id));
  }
  return out;
}

let running: Promise<ServerSyncResult | null> | null = null;

export function syncFromServer(): Promise<ServerSyncResult | null> {
  running ??= run().finally(() => { running = null; });
  return running;
}

async function run(): Promise<ServerSyncResult | null> {
  const lib = await fetchServerLibrary({ force: true });
  if (!lib) return null;
  await syncNow().catch(() => null);

  const uid = getCurrentUserId();
  const allMedia = (await db.media.toArray()).filter((m) => !m.deleted_at && m.user_id === uid);
  const result: ServerSyncResult = { imported: [], linked: [], removedDuplicates: 0, failed: [] };

  for (const id of duplicatesToRemove(allMedia)) {
    const segs = await db.media_segments.where('media_id').equals(id).toArray();
    for (const s of segs) if (!s.deleted_at) await softDelete('media_segments', s.id);
    await softDelete('media', id);
    result.removedDuplicates++;
  }
  const media = (await db.media.toArray()).filter((m) => !m.deleted_at && m.user_id === uid);
  const linked = new Set(media.map((m) => serverEpisodeId(m.local_key)).filter((x): x is string => !!x));
  const unlinked = media.filter((m) => !serverEpisodeId(m.local_key));
  const startsOf = async (m: MediaRow) => {
    const segs: MediaSegmentRow[] = await db.media_segments.where('media_id').equals(m.id).toArray();
    return { id: m.id, starts: new Set(segs.filter((s) => !s.deleted_at && s.start_ms != null).map((s) => s.start_ms!)) };
  };
  const candidates = await Promise.all(unlinked.map(startsOf));

  let lexicon: Awaited<ReturnType<typeof loadLexicon>> | null = null;
  for (const ep of lib.episodes) {
    if (linked.has(ep.id) || !ep.bundle) continue;
    const label = ep.part_label ? `${ep.title} · ${ep.part_label}` : ep.title;
    const match = matchByFingerprint(ep, candidates);
    if (match) {
      const m = media.find((x) => x.id === match)!;
      await putRow('media', { ...m, local_key: `${SERVER_KEY_PREFIX}${ep.id}` });
      candidates.splice(candidates.findIndex((c) => c.id === match), 1);
      result.linked.push(label);
      continue;
    }
    try {
      const res = await fetch(ep.bundle, { cache: 'no-store' });
      if (!res.ok) throw new Error(`the server answered ${res.status}`);
      lexicon ??= await loadLexicon();
      const prepared = prepareImport(await res.text(), 'episode.shizen.json', lexicon);
      if ('error' in prepared) throw new Error(prepared.error);
      const known = new Set(
        (await db.user_vocabulary.where('status').equals('known').toArray())
          .filter((r) => r.user_id === uid && !r.deleted_at)
          .map((r) => r.item_id),
      );
      await saveImport(
        {
          title: ep.title,
          mediaType: MEDIA_TYPES.includes(ep.media_type as MediaType) ? (ep.media_type as MediaType) : 'other',
          partLabel: ep.part_label,
          artworkUrl: null,
          status: 'planned',
          localKey: `${SERVER_KEY_PREFIX}${ep.id}`,
        },
        prepared,
        lexicon,
        known,
      );
      result.imported.push(label);
    } catch (e) {
      result.failed.push({ title: label, reason: e instanceof Error ? e.message : String(e) });
    }
  }
  return result;
}
