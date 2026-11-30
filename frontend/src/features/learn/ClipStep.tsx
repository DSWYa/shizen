import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { LessonClip, SentenceToken } from '@shizen/engine';
import { content } from '@shizen/engine/content';
import { Button, Card, Pill, ProvenanceBadge } from '../../components';
import { db } from '../../services/db';
import { attachFile, getSessionUrl, reopenFromHandle, supportsFileHandles, MEDIA_ACCEPT } from '../media/local-files';
import { GlossView } from '../media/Gloss';
import { TokenText } from '../media/TokenText';
import { useScript } from '../../hooks/use-script';
import { LearnerWord } from './LearnerWord';
import { getServerStatus, serverEpisodeId, serverFileUrl } from '../../services/media-server';

const fmt = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Plays [start, end] of a local video by seeking; the file never leaves the device. */
export function ClipVideo({ url, clip, onPlayed }: { url: string; clip: Pick<LessonClip, 'start_ms' | 'end_ms'>; onPlayed: () => void }) {
  const ref = useRef<HTMLVideoElement>(null);
  const stopAt = useRef<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const play = async () => {
    const v = ref.current;
    if (!v) return;
    setError(null);
    v.currentTime = Math.max(0, clip.start_ms / 1000 - 0.25);
    stopAt.current = clip.end_ms / 1000 + 0.35;
    try {
      await v.play();
      onPlayed();
    } catch {
      setError("The browser couldn't play this file.");
    }
  };
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    let raf = 0;
    const tick = () => {
      if (stopAt.current !== null && v.currentTime >= stopAt.current) {
        v.pause();
        stopAt.current = null;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="space-y-2">
      <video
        ref={ref}
        src={url}
        preload="metadata"
        playsInline
        onError={() => setError("This video format can't play in the browser (often HEVC/x265). Ask Claude to make a browser-friendly copy with the media tool.")}
        className="aspect-video w-full rounded-(--radius-control) bg-black"
      />
      <Button variant="secondary" onClick={() => void play()}>
        <span aria-hidden="true">▶</span> Play clip ({Math.max(1, Math.round((clip.end_ms - clip.start_ms) / 1000))} s)
      </Button>
      {error && <p role="alert" className="text-sm text-kohaku-300">{error}</p>}
    </div>
  );
}

export function ClipStep({ clip, onDone }: { clip: LessonClip; onDone: () => void }) {
  const script = useScript();
  const data = useLiveQuery(async () => {
    const media = await db.media.get(clip.mediaId);
    const segments = await db.media_segments
      .where('[media_id+idx]')
      .anyOf(clip.segmentIdxs.map((i) => [clip.mediaId, i]))
      .toArray();
    segments.sort((a, b) => a.idx - b.idx);
    return { media, segments };
  }, [clip]);
  const [pickedUrl, setUrl] = useState<string | null>(null);
  const [urlProblem, setUrlProblem] = useState<string | null>(null);
  const [phase, setPhase] = useState<'listen' | 'reveal'>('listen');
  const [played, setPlayed] = useState(false);
  const [caught, setCaught] = useState('');
  const [selected, setSelected] = useState<SentenceToken | null>(null);
  const [showEnglish, setShowEnglish] = useState(false);

  const localKey = data?.media?.local_key ?? null;
  const onServer = !!serverEpisodeId(localKey);
  const [serverUrl, setServerUrl] = useState<{ key: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!localKey || !serverEpisodeId(localKey)) return;
    let alive = true;
    void serverFileUrl(localKey, 'video').then((u) => { if (alive) setServerUrl({ key: localKey, url: u }); });
    return () => { alive = false; };
  }, [localKey]);
  const streamed = serverUrl && serverUrl.key === localKey ? serverUrl.url : null;
  // Streamed from the learner's media server, or a file attached earlier this session; otherwise they open it.
  const url = pickedUrl ?? (localKey ? getSessionUrl(localKey) : null) ?? streamed;

  const known = useMemo(() => new Set<string>(), []);
  const newSet = useMemo(() => new Set(clip.newItemIds), [clip]);
  if (!data) return <p className="py-12 text-center text-washi-400">Loading the clip…</p>;
  const { media, segments } = data;
  if (!media) return <Card>That media item is no longer in your library. <Button onClick={onDone}>Continue</Button></Card>;

  const machine = media.transcript_format === 'whisper';
  const source = `${media.title}${media.part_label ? ` · ${media.part_label}` : ''} · ${fmt(clip.start_ms)}`;
  const tokens: SentenceToken[] = segments.flatMap((s, i) => [...(i > 0 ? [{ surface: '\n' }] : []), ...(s.tokens ?? [{ surface: s.text }])]);
  const vocab = selected?.vocabId ? content.vocab.get(selected.vocabId) : undefined;
  const english = [...new Set(segments.map((s) => s.translation).filter((t): t is string => !!t))].join(' ');

  const reopen = async () => {
    if (!localKey) return;
    const r = await reopenFromHandle(localKey);
    if (r === 'denied') setUrlProblem('Permission was not given. Pick the file instead.');
    else if (r === 'missing') setUrlProblem("SHIZEN couldn't find the file again. Pick it instead.");
    else setUrl(r);
  };
  const pick = async (file: File | undefined) => {
    if (!file || !localKey) return;
    setUrl(await attachFile(localKey, file));
  };

  return (
    <Card tone="raised" className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold text-washi-50">{phase === 'listen' ? 'Watch first' : 'What was said'}</h2>
        <ProvenanceBadge provenance="authentic" source={source} />
        {machine && <Pill tone="kohaku" title="Transcribed by speech recognition; lines can be misheard.">Machine transcript</Pill>}
      </div>

      {!url ? (
        <div className="space-y-3 rounded-(--radius-control) border border-sumi-600 bg-sumi-850 p-4">
          {onServer ? (
            <p className="text-washi-300">
              {serverUrl === null
                ? 'Loading the clip from your media server…'
                : getServerStatus().state === 'error'
                  ? `This clip streams from your PC, but: ${(getServerStatus() as { message: string }).message}`
                  : getServerStatus().state === 'off'
                    ? 'This clip streams from your PC’s media server, which isn’t set up in this browser yet (Settings → Media server).'
                    : 'Your media server has no browser-friendly video for this episode yet.'}
            </p>
          ) : (
            <p className="text-washi-300">
              This clip is from <span className="text-washi-50">{media.title}</span>. The video stays on your device, so SHIZEN
              needs you to open it once per visit.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {supportsFileHandles() && !onServer && <Button onClick={() => void reopen()}>Open the video</Button>}
            <label className="inline-flex cursor-pointer items-center rounded-(--radius-control) border border-sumi-500 bg-sumi-700 px-4 py-2 text-sm text-washi-50 hover:bg-sumi-600">
              Choose the file…
              <input type="file" accept={MEDIA_ACCEPT} className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
            </label>
            <Button variant="ghost" onClick={onDone}>Skip the clip</Button>
          </div>
          {urlProblem && <p className="text-sm text-kohaku-300">{urlProblem}</p>}
        </div>
      ) : (
        <ClipVideo url={url} clip={clip} onPlayed={() => setPlayed(true)} />
      )}

      {phase === 'listen' ? (
        <div className="space-y-3">
          <label className="block text-sm text-washi-300">
            What did you catch? <span className="text-washi-500">(optional, not graded)</span>
            <textarea
              value={caught}
              onChange={(e) => setCaught(e.target.value)}
              rows={2}
              className="mt-1 w-full rounded-(--radius-control) border border-sumi-500 bg-sumi-700 px-3 py-2 text-washi-50"
            />
          </label>
          <Button onClick={() => setPhase('reveal')} variant={played || !url ? 'primary' : 'secondary'}>Show the line</Button>
        </div>
      ) : (
        <div className="space-y-4">
          <p lang="ja" className="text-2xl leading-relaxed text-washi-50">
            <TokenText tokens={tokens} known={known} learning script={script} onToken={setSelected} />
          </p>
          {caught.trim() && <p className="text-sm text-washi-400">You caught: <span className="text-washi-200">{caught.trim()}</span></p>}
          <div className="min-h-12 rounded-(--radius-control) border border-sumi-600 bg-sumi-850 px-4 py-3 text-sm" aria-live="polite">
            {selected ? (
              <div className="space-y-1">
                <p lang="ja" className="text-base text-washi-50">
                  <LearnerWord token={selected} />
                </p>
                {vocab ? (
                  <p className="text-washi-200">
                    {vocab.meanings.join('; ')}
                    {newSet.has(vocab.id) && <span className="ml-2 text-fuji-200">· today's new word</span>}
                  </p>
                ) : selected.gloss ? (
                  <GlossView gloss={selected.gloss} />
                ) : (
                  <p className="text-washi-400">Not in SHIZEN's word list yet.</p>
                )}
              </div>
            ) : (
              <p className="text-washi-400">Tap a word for details. Today's new {clip.newItemIds.length === 1 ? 'word is' : 'words are'} underlined.</p>
            )}
          </div>
          {english ? (
            <div className="space-y-1">
              {showEnglish ? (
                <>
                  <p className="text-washi-100">{english}</p>
                  <p className="text-xs text-washi-500">
                    From {media.translation_source ?? 'the English subtitles in your release'}. Subtitles are adapted for
                    reading, so they give the meaning, not a word-for-word match.
                  </p>
                </>
              ) : (
                <Button variant="secondary" onClick={() => setShowEnglish(true)}>Show the English</Button>
              )}
            </div>
          ) : (
            <p className="text-xs text-washi-500">
              There's no English line for this clip (your release has no text subtitles in English here), so focus on the
              new word and anything you recognise.
            </p>
          )}
          {machine && <p className="text-xs text-washi-500">This line came from speech recognition and may be misheard.</p>}
          <Button onClick={onDone}>Continue</Button>
        </div>
      )}
    </Card>
  );
}
