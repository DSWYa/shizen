/**
 * Real audio for words: the lines in the learner's own episodes where a word is
 * said, limited to episodes with lesson audio on this device (see lesson-audio).
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { findWordLines, type WordLine } from '@shizen/engine/media/index';
import { db } from './db';
import { lessonAudioVersion, mediaWithLessonAudio, subscribeLessonAudio } from './lesson-audio';

export interface PlayableLine extends WordLine {
  title: string;
}

type Source = { mediaId: string; title: string; segments: Parameters<typeof findWordLines>[0][number]['segments'] };

let cache: { key: string; sources: Source[] } | null = null;

async function loadSources(): Promise<Source[]> {
  const withAudio = await mediaWithLessonAudio();
  if (withAudio.size === 0) return [];
  const media = (await db.media.bulkGet([...withAudio])).filter((m): m is NonNullable<typeof m> => !!m && !m.deleted_at);
  const count = await db.media_segments.count();
  const key = `${lessonAudioVersion()}|${media.map((m) => `${m.id}:${m.updated_at}`).join(',')}|${count}`;
  if (cache?.key === key) return cache.sources;
  const sources: Source[] = [];
  for (const m of media) {
    const segments = (await db.media_segments.where('media_id').equals(m.id).toArray()).filter((s) => !s.deleted_at);
    sources.push({ mediaId: m.id, title: m.part_label ? `${m.title} · ${m.part_label}` : m.title, segments });
  }
  cache = { key, sources };
  return sources;
}

export async function wordLines(vocabId: string, limit = 5): Promise<PlayableLine[]> {
  const sources = await loadSources();
  const titles = new Map(sources.map((s) => [s.mediaId, s.title]));
  return findWordLines(sources, vocabId, limit).map((l) => ({ ...l, title: titles.get(l.mediaId) ?? '' }));
}

/** Lines for a word (null while loading). Updates when lesson audio is added or removed. */
export function useWordLines(vocabId: string | undefined): PlayableLine[] | null {
  const audioVersion = useSyncExternalStore(subscribeLessonAudio, lessonAudioVersion, () => 0);
  const [lines, setLines] = useState<{ id: string; v: number; lines: PlayableLine[] } | null>(null);
  useEffect(() => {
    if (!vocabId) return;
    let alive = true;
    void wordLines(vocabId).then((l) => { if (alive) setLines({ id: vocabId, v: audioVersion, lines: l }); }).catch(() => undefined);
    return () => { alive = false; };
  }, [vocabId, audioVersion]);
  if (!vocabId) return [];
  return lines && lines.id === vocabId && lines.v === audioVersion ? lines.lines : null;
}
