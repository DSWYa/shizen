import { useEffect, useState, useSyncExternalStore } from 'react';
import { lessonAudioInfo, lessonAudioVersion, removeLessonAudio, saveLessonAudio, subscribeLessonAudio } from '../../services/lesson-audio';

/** Add or remove an episode's lesson audio (the media tool's small .m4a), stored on this device only. */
export function LessonAudioPanel({ mediaId, fromServer = false }: { mediaId: string; fromServer?: boolean }) {
  const version = useSyncExternalStore(subscribeLessonAudio, lessonAudioVersion, () => 0);
  const [info, setInfo] = useState<{ v: number; value: { name: string; size: number } | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void lessonAudioInfo(mediaId).then((value) => { if (alive) setInfo({ v: version, value }); });
    return () => { alive = false; };
  }, [mediaId, version]);
  const current = info && info.v === version ? info.value : undefined;

  const add = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('audio/') && !/\.(m4a|aac|mp3|ogg|opus)$/i.test(file.name)) {
      setError('Choose the .m4a file from generated/audio-packs/ (not the video).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await saveLessonAudio(mediaId, file);
    } catch {
      setError("The browser couldn't store the file (storage may be full).");
    } finally {
      setBusy(false);
    }
  };

  if (fromServer && current === null) {
    return (
      <div className="space-y-1 rounded-2xl border border-white/5 bg-[#14111c] p-4 text-sm">
        <p className="font-medium text-violet-100">Lesson audio</p>
        <p className="text-violet-200/70">
          Streams from your PC’s media server, so Listen buttons play real lines from this episode whenever the server is
          reachable. Nothing to add here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-2xl border border-white/5 bg-[#14111c] p-4 text-sm">
      <p className="font-medium text-violet-100">Lesson audio</p>
      {current === undefined ? (
        <p className="text-violet-200/50">Checking…</p>
      ) : current ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-violet-200/80">
            Saved on this device ({(current.size / 1e6).toFixed(1)} MB). Listen buttons in lessons and reviews play real lines from this episode.
          </p>
          <button type="button" className="rounded-lg border border-white/10 px-3 py-1.5 text-violet-200/70 hover:bg-white/5" onClick={() => void removeLessonAudio(mediaId)}>
            Remove
          </button>
        </div>
      ) : (
        <>
          <p className="text-violet-200/70">
            Add this episode's small audio file so Listen buttons can play real lines where words are said, without
            reopening the video. It's the .m4a the media tool made in <span className="font-mono text-xs">generated/audio-packs/</span>,
            and it stays on this device.
          </p>
          <label className="inline-block cursor-pointer rounded-lg border border-violet-400/40 bg-violet-400/10 px-3 py-2 text-violet-100 hover:bg-violet-400/20">
            {busy ? 'Saving…' : 'Add lesson audio…'}
            <input type="file" accept="audio/*,.m4a" className="sr-only" disabled={busy} onChange={(e) => { void add(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
        </>
      )}
      {error && <p className="text-amber-200/80">{error}</p>}
    </div>
  );
}
