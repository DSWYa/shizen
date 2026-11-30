/** Playing scene lines: the episode's video when this device has it, else its lesson audio. */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { LessonClip, MediaRow, MediaSegmentRow } from '@shizen/engine';
import { formatTimestamp } from '@shizen/engine/media/index';
import { Button, ButtonLink } from '../../../components';
import { db } from '../../../services/db';
import { lessonAudioVersion, mediaWithLessonAudio, playLine, subscribeLessonAudio } from '../../../services/lesson-audio';
import { serverFileUrl, serverEpisodeId } from '../../../services/media-server';
import { getSessionUrl } from '../../media/local-files';
import { ClipVideo } from '../ClipStep';

export const sourceLabel = (m: Pick<MediaRow, 'title' | 'part_label'> | undefined, startMs: number) =>
  m ? `${m.title}${m.part_label ? ` · ${m.part_label}` : ''} · ${formatTimestamp(startMs)}` : formatTimestamp(startMs);

/** Media rows by id (titles for line sources). */
export function useMediaRows(ids: readonly string[]): Map<string, MediaRow> {
  const key = [...new Set(ids)].sort().join(',');
  const rows = useLiveQuery(async () => (await db.media.bulkGet(key ? key.split(',') : [])).filter((m): m is MediaRow => !!m), [key]);
  return new Map((rows ?? []).map((m) => [m.id, m]));
}

/** Episodes whose lines this device can play (lesson audio or the media server). */
export function usePlayableMedia(): Set<string> | null {
  const version = useSyncExternalStore(subscribeLessonAudio, lessonAudioVersion, () => 0);
  const [ids, setIds] = useState<{ v: number; ids: Set<string> } | null>(null);
  useEffect(() => {
    let alive = true;
    void mediaWithLessonAudio().then((s) => { if (alive) setIds({ v: version, ids: s }); }).catch(() => undefined);
    return () => { alive = false; };
  }, [version]);
  return ids?.ids ?? null;
}

/** The clip's lines and a way to watch it: video (server or attached file) or null. */
export function useClipData(clip: LessonClip) {
  const data = useLiveQuery(async () => {
    const media = await db.media.get(clip.mediaId);
    const segments = await db.media_segments.where('[media_id+idx]').anyOf(clip.segmentIdxs.map((i) => [clip.mediaId, i])).toArray();
    segments.sort((a, b) => a.idx - b.idx);
    return { media, segments: segments.filter((s) => !s.deleted_at) as MediaSegmentRow[] };
  }, [clip]);
  const key = data?.media?.local_key ?? null;
  const [videoUrl, setVideoUrl] = useState<{ key: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!key) return;
    const session = getSessionUrl(key);
    if (session) { setVideoUrl({ key, url: session }); return; }
    if (!serverEpisodeId(key)) { setVideoUrl({ key, url: null }); return; }
    let alive = true;
    void serverFileUrl(key, 'video').then((url) => { if (alive) setVideoUrl({ key, url }); });
    return () => { alive = false; };
  }, [key]);
  return {
    loading: data === undefined || (!!key && videoUrl?.key !== key),
    media: data?.media,
    segments: data?.segments ?? [],
    videoUrl: videoUrl && videoUrl.key === key ? videoUrl.url : null,
  };
}

/** One line from an episode: plays its audio (no video). */
export function LinePlayButton({ mediaId, start_ms, end_ms, label = 'Play', onPlayed }: {
  mediaId: string; start_ms: number; end_ms: number; label?: string; onPlayed?: () => void;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button
        variant="secondary"
        onClick={() => void playLine(mediaId, start_ms, end_ms).then((ok) => { setFailed(!ok); if (ok) onPlayed?.(); })}
      >
        <span aria-hidden="true">▶</span> {label}
      </Button>
      {failed && <span role="alert" className="text-xs text-kohaku-300">Couldn't play it. Is the media server running, or the lesson audio added for this episode?</span>}
    </span>
  );
}

/** Watch (video) or hear (lesson audio) a clip; explains what's missing when neither is available. */
export function ScenePlayer({ clip, videoUrl, playable, onPlayed }: {
  clip: LessonClip; videoUrl: string | null; playable: boolean; onPlayed: () => void;
}) {
  if (videoUrl) return <ClipVideo url={videoUrl} clip={clip} onPlayed={onPlayed} />;
  if (playable) return <LinePlayButton mediaId={clip.mediaId} start_ms={clip.start_ms} end_ms={clip.end_ms} label={`Play the scene (${Math.max(1, Math.round((clip.end_ms - clip.start_ms) / 1000))} s)`} onPlayed={onPlayed} />;
  return (
    <div className="space-y-2 rounded-(--radius-control) border border-sumi-600 bg-sumi-850 p-3 text-sm text-washi-300">
      <p>
        This device has no video or audio for this episode, so the scene starts as text. Connect your PC's media server to
        hear it (it also works on your phone).
      </p>
      <ButtonLink to="/settings" variant="ghost" size="sm">Media server settings</ButtonLink>
    </div>
  );
}
