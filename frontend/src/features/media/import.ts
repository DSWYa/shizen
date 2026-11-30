/** Parse an imported subtitle / transcript / bundle file and save it via putRow. */
import {
  buildLinker, computeMediaStats, importBundleSegments, parseBundle, parseSubtitles,
  type LexiconEntry, type MediaBundle, type ParsedSegment,
} from '@shizen/engine/media/index';
import type { MediaRow, MediaType, SentenceToken, SourceToken } from '@shizen/engine';
import { putRow, softDelete } from '../../services/db';

export type ImportedSegment = ParsedSegment & { tokens: SentenceToken[]; translation?: string | null; sourceTokens?: SourceToken[] | null };

export interface PreparedImport {
  fileName: string;
  transcriptFormat: NonNullable<MediaRow['transcript_format']>;
  segments: ImportedSegment[];
  warnings: string[];
  machineTranscript: boolean;
  /** e.g. "SudachiPy (lemma-linked)" or "in-browser lexicon matcher (approximate)". */
  linkedWith: string;
  /** Where the line translations came from, if the bundle carries any. */
  translationSource: string | null;
}

export const TRANSCRIPT_ACCEPT = '.srt,.vtt,.ass,.ssa,.txt,.json';

export async function readFileText(file: Blob): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result ?? ''));
    r.onerror = () => reject(r.error);
    r.readAsText(file);
  });
}

function describeTranslation(t: MediaBundle['translation']): string | null {
  if (!t) return null;
  return t.source === 'embedded' ? `English subtitles in your release (${t.label})` : `English subtitle file ${t.label}`;
}

export function prepareImport(text: string, fileName: string, lexicon: readonly LexiconEntry[]): PreparedImport | { error: string } {
  if (/\.json$/i.test(fileName)) {
    const parsed = parseBundle(text);
    if (!parsed.ok) return { error: parsed.error };
    const { segments, relinked } = importBundleSegments(parsed.bundle, lexicon);
    const tokenized = parsed.bundle.tokenizer !== null;
    return {
      fileName: parsed.bundle.source.file,
      transcriptFormat: parsed.bundle.source.format,
      segments,
      warnings: relinked && tokenized ? [`${relinked} line(s) had tokens that didn't match their text and were re-linked in the browser.`] : [],
      machineTranscript: parsed.bundle.machine_transcript,
      linkedWith: tokenized ? `${parsed.bundle.tokenizer} (linked by dictionary form)` : 'in-browser lexicon matcher (approximate)',
      translationSource: describeTranslation(parsed.bundle.translation),
    };
  }
  const result = parseSubtitles(text, fileName);
  if (result.segments.length === 0) return { error: 'No subtitle lines found in this file.' };
  const linker = buildLinker(lexicon);
  return {
    fileName,
    transcriptFormat: result.format,
    segments: result.segments.map((s) => ({ ...s, tokens: linker.link(s.text) })),
    warnings: result.warnings,
    machineTranscript: false,
    linkedWith: 'in-browser lexicon matcher (approximate)',
    translationSource: null,
  };
}

export interface NewMediaInput {
  title: string;
  mediaType: MediaType;
  partLabel: string | null;
  artworkUrl: string | null;
  status: MediaRow['status'];
  localKey: string | null;
}

/** Store the MediaRow and its MediaSegmentRows. Returns the new media id. */
export async function saveImport(
  input: NewMediaInput,
  prepared: PreparedImport | null,
  lexicon: readonly LexiconEntry[],
  known: ReadonlySet<string>,
): Promise<string> {
  const id = crypto.randomUUID();
  const stats = prepared && lexicon.length > 0 ? computeMediaStats(prepared.segments, known) : null;
  await putRow('media', {
    id,
    title: input.title.trim(),
    media_type: input.mediaType,
    part_label: input.partLabel?.trim() || null,
    series_id: null,
    artwork_url: input.artworkUrl?.trim() || null,
    local_key: input.localKey,
    transcript_format: prepared ? (prepared.machineTranscript ? 'whisper' : prepared.transcriptFormat) : null,
    translation_source: prepared?.translationSource ?? null,
    status: input.status,
    stats,
  });
  for (const s of prepared?.segments ?? []) {
    await putRow('media_segments', {
      id: crypto.randomUUID(),
      media_id: id,
      idx: s.idx,
      start_ms: s.start_ms,
      end_ms: s.end_ms,
      text: s.text,
      tokens: s.tokens,
      speaker: s.speaker,
      translation: s.translation ?? null,
      source_tokens: s.sourceTokens ?? null,
    });
  }
  return id;
}

/**
 * Swap a media item's transcript for a new import, keeping the item, its progress
 * status and its attached video. Old lines are soft-deleted (the deletion syncs).
 */
export async function replaceTranscript(
  media: MediaRow,
  oldSegmentIds: readonly string[],
  prepared: PreparedImport,
  lexicon: readonly LexiconEntry[],
  known: ReadonlySet<string>,
): Promise<void> {

  for (const id of oldSegmentIds) await softDelete('media_segments', id);
  for (const s of prepared.segments) {
    await putRow('media_segments', {
      id: crypto.randomUUID(),
      media_id: media.id,
      idx: s.idx,
      start_ms: s.start_ms,
      end_ms: s.end_ms,
      text: s.text,
      tokens: s.tokens,
      speaker: s.speaker,
      translation: s.translation ?? null,
      source_tokens: s.sourceTokens ?? null,
    });
  }
  await putRow('media', {
    ...media,
    transcript_format: prepared.machineTranscript ? 'whisper' : prepared.transcriptFormat,
    translation_source: prepared.translationSource,
    stats: lexicon.length > 0 ? computeMediaStats(prepared.segments, known) : null,
  });
}
