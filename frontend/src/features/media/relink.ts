/**
 * Automatic re-linking of imported media when the curriculum (or the linking
 * rules) change.
 *
 * Bundle imports keep each line's tokenizer morphemes (`source_tokens`). When
 * the lexicon fingerprint differs from the one the device last linked with,
 * every stored line is re-linked from those morphemes, with no file needed,
 * and media stats are recomputed. Lines imported from plain subtitle files have
 * no morphemes and are left alone.
 */
import { computeMediaStats, createSegmentLinker, lexiconFingerprint } from '@shizen/engine/media/index';
import type { MediaSegmentRow } from '@shizen/engine';
import { db, getCurrentUserId, putRow } from '../../services/db';
import { loadLexicon } from './lexicon';

const META_KEY = 'media-relink-fingerprint';

export interface RelinkResult {
  skipped: boolean;
  fingerprint: string;
  linesChanged: number;
  mediaUpdated: number;
  /** Media items whose lines have no stored morphemes (re-import once to enable re-linking). */
  needsReimport: number;
}

let running: Promise<RelinkResult> | null = null;

export function relinkStoredMedia(options: { force?: boolean } = {}): Promise<RelinkResult> {
  running ??= run(options).finally(() => { running = null; });
  return running;
}

async function run({ force = false }: { force?: boolean }): Promise<RelinkResult> {
  const lexicon = await loadLexicon();
  const fingerprint = lexiconFingerprint(lexicon);
  const saved = (await db.meta.get(META_KEY))?.value;
  if (!force && saved === fingerprint) return { skipped: true, fingerprint, linesChanged: 0, mediaUpdated: 0, needsReimport: 0 };

  const link = createSegmentLinker(lexicon);
  const segments = (await db.media_segments.toArray()).filter((s) => !s.deleted_at);
  const byMedia = new Map<string, MediaSegmentRow[]>();
  for (const s of segments) byMedia.set(s.media_id, [...(byMedia.get(s.media_id) ?? []), s]);

  const uid = getCurrentUserId();
  const known = new Set(
    (await db.user_vocabulary.where('status').equals('known').toArray())
      .filter((r) => r.user_id === uid && !r.deleted_at)
      .map((r) => r.item_id),
  );

  let linesChanged = 0;
  let mediaUpdated = 0;
  let needsReimport = 0;
  for (const [mediaId, rows] of byMedia) {
    if (!rows.some((r) => r.source_tokens?.length)) {
      needsReimport++;
      continue;
    }
    const updated: MediaSegmentRow[] = [];
    let changed = false;
    for (const row of rows) {
      if (!row.source_tokens?.length) { updated.push(row); continue; }
      const { tokens, fromSource } = link(row.text, row.source_tokens);
      if (fromSource && JSON.stringify(tokens) !== JSON.stringify(row.tokens)) {
        updated.push(await putRow('media_segments', { ...row, tokens }));
        linesChanged++;
        changed = true;
      } else {
        updated.push(row);
      }
    }
    const media = await db.media.get(mediaId);
    if (media && !media.deleted_at && (changed || !media.stats)) {
      await putRow('media', { ...media, stats: computeMediaStats(updated, known) });
      mediaUpdated++;
    }
  }
  await db.meta.put({ key: META_KEY, value: fingerprint });
  return { skipped: false, fingerprint, linesChanged, mediaUpdated, needsReimport };
}
