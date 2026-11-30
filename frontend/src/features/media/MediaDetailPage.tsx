import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { MediaRow, MediaSegmentRow, SentenceToken } from '@shizen/engine';
import {
  buildLinker, computeMediaStats, formatTimestamp, isDialogueSegment, selectClips, tokenRole,
} from '@shizen/engine/media/index';
import { putRow, softDelete } from '../../services/db';
import { Artwork } from './Artwork';
import { prepareImport, readFileText, replaceTranscript, TRANSCRIPT_ACCEPT } from './import';
import { useMedia, useSegments } from './data';
import { COVERAGE_CAPTION, DIFFICULTY_LABEL, STATUSES, difficultyBand, pct, transcriptLabel, typeLabel } from './labels';
import { useKnownSet, useLexicon } from './lexicon';
import { attachFile, forgetLocalFile, getLocalRecord, getSessionUrl, MEDIA_ACCEPT, newLocalKey, reopenFromHandle } from './local-files';
import { GlossView } from './Gloss';
import { LessonAudioPanel } from './LessonAudioPanel';
import { TokenText } from './TokenText';
import { useScript } from '../../hooks/use-script';
import { serverEpisodeId, serverFileUrl, getServerStatus } from '../../services/media-server';

type Mode = 'exploration' | 'learning' | 'challenge' | 'listening';

const MODES: { id: Mode; label: string; ja: string; blurb: string }[] = [
  { id: 'exploration', label: 'Exploration', ja: '探索', blurb: 'Clickable transcript. Tap a line to jump there, tap a word for its meaning, replay a single line.' },
  { id: 'learning', label: 'Learning', ja: '学習', blurb: 'Japanese subtitles with readings over words you don’t know yet, and new vocabulary underlined.' },
  { id: 'challenge', label: 'Challenge', ja: '挑戦', blurb: 'Lines made only of words you know are hidden. Only lines with something new stay visible.' },
  { id: 'listening', label: 'Listening', ja: '聴解', blurb: 'No subtitles. Listen first, then reveal the transcript if you want to check.' },
];

type Seg = MediaSegmentRow & { tokens: SentenceToken[] };

function useLocalMedia(media: MediaRow | null | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  const [remembered, setRemembered] = useState<{ name: string; canReopen: boolean } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const key = media?.local_key ?? null;
  const [fromServer, setFromServer] = useState(false);
  useEffect(() => {
    if (!key) { setUrl(null); setRemembered(null); return; }
    setUrl(getSessionUrl(key));
    if (serverEpisodeId(key)) {
      // Streamed from the learner's own media server (their PC).
      let alive = true;
      setRemembered(null);
      void serverFileUrl(key, 'video').then((u) => {
        if (!alive) return;
        if (u) { setUrl((cur) => cur ?? u); setFromServer(true); setMessage(null); }
        else {
          const st = getServerStatus();
          setMessage(st.state === 'error' ? st.message : st.state === 'off'
            ? 'This episode streams from your PC’s media server, which isn’t set up in this browser (Settings → Media server). You can also select the file below.'
            : 'Your media server has no browser-friendly video for this episode yet.');
        }
      });
      return () => { alive = false; };
    }
    void getLocalRecord(key).then((r) => setRemembered(r ? { name: r.name, canReopen: !!r.handle } : null));
  }, [key]);

  async function attach(file: File) {
    if (!media) return;
    const k = media.local_key ?? newLocalKey();
    if (!media.local_key) await putRow('media', { ...media, local_key: k });
    setUrl(await attachFile(k, file));
    setMessage(null);
  }
  async function reopen() {
    if (!key) return;
    const r = await reopenFromHandle(key);
    if (r === 'denied') setMessage('Permission to read the file was not granted.');
    else if (r === 'missing') setMessage('The remembered file could not be opened (moved or deleted?). Select it again below.');
    else { setUrl(r); setMessage(null); }
  }
  return { url, remembered, message, attach, reopen, fromServer };
}

export function MediaDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const media = useMedia(id);
  const rows = useSegments(id);
  const { lexicon, byId } = useLexicon();
  const known = useKnownSet();
  const local = useLocalMedia(media);
  const videoRef = useRef<HTMLVideoElement>(null);
  const stopAt = useRef<number | null>(null);
  const [now, setNow] = useState(-1);
  const [mode, setMode] = useState<Mode>('exploration');
  const script = useScript();
  const [selected, setSelected] = useState<SentenceToken | null>(null);
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [showListeningTranscript, setShowListeningTranscript] = useState(false);
  const [relinking, setRelinking] = useState(false);
  const [replaceNote, setReplaceNote] = useState<string | null>(null);
  const [showEnglish, setShowEnglish] = useState(false);

  const linker = useMemo(() => buildLinker(lexicon), [lexicon]);
  // Use stored tokens when they carry links; otherwise (imported before a lexicon existed) link live.
  const segments: Seg[] = useMemo(() => {
    const list = rows ?? [];
    const storedHasLinks = list.some((s) => s.tokens?.some((t) => t.vocabId));
    return list.map((s) => ({ ...s, tokens: storedHasLinks && s.tokens ? s.tokens : linker.link(s.text) }));
  }, [rows, linker]);

  const stats = useMemo(() => (lexicon.length > 0 && segments.length > 0 ? computeMediaStats(segments, known) : null), [segments, known, lexicon.length]);
  const clips = useMemo(() => (lexicon.length > 0 ? selectClips(segments, known, { limit: 6 }) : []), [segments, known, lexicon.length]);

  // Keep the library's stored estimate in step with what this page computes.
  useEffect(() => {
    if (!media || !stats) return;
    const old = media.stats;
    const changed = !old || old.segmentCount !== stats.segmentCount ||
      Math.abs(old.estimatedCoverage - stats.estimatedCoverage) > 0.005 || Math.abs(old.difficulty - stats.difficulty) > 0.01;
    if (changed) void putRow('media', { ...media, stats });
  }, [media, stats]);

  if (media === undefined || rows === undefined) return <p className="text-sm text-violet-200/60">Loading…</p>;
  if (media === null) {
    return (
      <section className="space-y-3 text-violet-50">
        <p>This media item doesn’t exist on this device.</p>
        <Link to="/media" className="text-violet-300 hover:underline">Back to library</Link>
      </section>
    );
  }
  const m = media;

  const hasVideo = !!local.url;
  const active = segments.filter((s) => s.start_ms !== null && s.end_ms !== null && s.start_ms <= now && now < s.end_ms);
  const allKnown = (s: Seg) => s.tokens.every((t) => tokenRole(t, known) !== 'unknown');

  function seek(s: Seg, replay = false) {
    const v = videoRef.current;
    if (!v || s.start_ms === null) return;
    v.currentTime = s.start_ms / 1000;
    stopAt.current = replay && s.end_ms !== null ? s.end_ms : null;
    void v.play().catch(() => undefined);
  }
  function seekRange(start: number, end: number) {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = start / 1000;
    stopAt.current = end;
    void v.play().catch(() => undefined);
  }
  function onTime() {
    const v = videoRef.current;
    if (!v) return;
    const t = v.currentTime * 1000;
    setNow(t);
    if (stopAt.current !== null && t >= stopAt.current) { v.pause(); stopAt.current = null; }
  }

  async function relink() {
    setRelinking(true);
    for (const s of rows ?? []) await putRow('media_segments', { ...s, tokens: linker.link(s.text) });
    setRelinking(false);
  }
  async function replace(file: File | undefined) {
    if (!file) return;
    setReplaceNote('Importing…');
    const prepared = prepareImport(await readFileText(file), file.name, lexicon);
    if ('error' in prepared) { setReplaceNote(prepared.error); return; }
    await replaceTranscript(m, (rows ?? []).map((r) => r.id), prepared, lexicon, known);
    setReplaceNote(
      `Replaced with ${prepared.segments.length} lines from ${prepared.fileName}.` +
        (/\.json$/i.test(file.name)
          ? ''
          : ' This was a plain subtitle file, so words were matched in the browser (approximate). For the most accurate links, choose the .shizen.json file the media tool made in generated/bundles/.'),
    );
  }
  async function remove() {
    if (!window.confirm(`Remove “${m.title}” and its transcript from your library? The deletion also syncs to your other devices.`)) return;
    for (const s of rows ?? []) await softDelete('media_segments', s.id);
    await softDelete('media', m.id);
    if (m.local_key) await forgetLocalFile(m.local_key);
    navigate('/media');
  }

  const showTranscript = mode !== 'listening' || showListeningTranscript;
  const overlayLines = mode === 'learning' ? active : mode === 'challenge' ? active.filter((s) => !allKnown(s)) : [];
  const selectedEntry = selected?.vocabId ? byId.get(selected.vocabId) : undefined;

  return (
    <section className="mx-auto max-w-5xl space-y-6 pb-28 text-violet-50">
      <Link to="/media" className="text-sm text-violet-300 hover:underline">← Library</Link>

      <header className="flex gap-4">
        <div className="h-36 w-26 shrink-0 overflow-hidden rounded-xl border border-white/5 sm:h-44 sm:w-32">
          <Artwork title={m.title} url={m.artwork_url} />
        </div>
        <div className="min-w-0 space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">{m.title}</h1>
          <p className="text-sm text-violet-200/60">{typeLabel(m.media_type)}{m.part_label ? ` · ${m.part_label}` : ''} · {transcriptLabel(m.transcript_format)}</p>
          <label className="flex items-center gap-2 text-sm text-violet-200/70">Status
            <select
              className="rounded-lg border border-white/10 bg-[#17141f] px-2 py-1 text-violet-50"
              value={m.status}
              onChange={(e) => void putRow('media', { ...m, status: e.target.value as MediaRow['status'] })}
            >
              {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </label>
          <p className="text-xs text-violet-200/50">
            {m.transcript_format === 'whisper'
              ? 'Machine transcript from speech recognition: it may contain mistakes or lines that were never said.'
              : m.transcript_format
                ? 'Lines come from your subtitle file (authentic subtitles; subtitles can differ from what is spoken).'
                : 'No transcript imported.'}
          </p>
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/5 bg-[#14111c] p-4">
          {stats ? (
            <>
              <p className="text-2xl font-semibold text-violet-300">{pct(stats.estimatedCoverage)}</p>
              <p className="text-xs text-violet-200/60">{COVERAGE_CAPTION}</p>
            </>
          ) : (
            <p className="text-sm text-violet-200/60">
              {segments.length === 0 ? 'No transcript, so there is nothing to estimate.' : 'No SHIZEN vocabulary list is loaded yet, so coverage can’t be estimated.'}
            </p>
          )}
        </div>
        <div className="rounded-2xl border border-white/5 bg-[#14111c] p-4 text-sm">
          <p><span className="text-violet-200/60">Difficulty (heuristic):</span> {DIFFICULTY_LABEL[difficultyBand(stats)]}</p>
          <p><span className="text-violet-200/60">Distinct words (approx.):</span> {stats ? stats.uniqueVocab : '—'}</p>
          <p><span className="text-violet-200/60">Lines:</span> {segments.length}</p>
        </div>
        <div className="rounded-2xl border border-white/5 bg-[#14111c] p-4 text-sm">
          <p className="text-violet-200/60">New vocabulary in this media</p>
          {stats && stats.newVocabCandidates.length > 0 ? (
            <p className="mt-1 flex flex-wrap gap-1">
              {stats.newVocabCandidates.slice(0, 12).map((vid) => (
                <span key={vid} className="rounded-md bg-violet-500/15 px-1.5 py-0.5 text-violet-100">{byId.get(vid)?.written ?? vid}</span>
              ))}
            </p>
          ) : <p className="mt-1 text-violet-200/50">{stats ? 'None linked.' : '—'}</p>}
          <p className="mt-2 text-xs text-violet-200/40">Known grammar per line: not built yet.</p>
        </div>
      </div>

      <div className="space-y-2">
        {hasVideo ? (
          <div className="relative overflow-hidden rounded-2xl bg-black">
            <video ref={videoRef} src={local.url!} controls playsInline onTimeUpdate={onTime} onSeeked={onTime} className="max-h-[60vh] w-full" />
            {overlayLines.length > 0 && (
              <div className="pointer-events-none absolute inset-x-0 bottom-14 flex flex-col items-center gap-1 px-4">
                {overlayLines.map((s) => (
                  <p key={s.id} className="pointer-events-auto whitespace-pre-line rounded-lg bg-black/75 px-3 py-1 text-center text-xl leading-relaxed">
                    <TokenText tokens={s.tokens} known={known} learning={mode === 'learning'} script={mode === 'learning' ? script : undefined} onToken={setSelected} />
                  </p>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2 rounded-2xl border border-white/5 bg-[#14111c] p-4 text-sm">
            {local.remembered?.canReopen ? (
              <button type="button" onClick={() => void local.reopen()} className="rounded-lg bg-violet-500 px-3 py-2 text-white hover:bg-violet-400">
                Reopen {local.remembered.name}
              </button>
            ) : local.remembered ? (
              <p className="text-violet-200/70">Select <span className="font-medium">{local.remembered.name}</span> again to play it (local files can’t be reopened automatically in this browser).</p>
            ) : serverEpisodeId(m.local_key) ? (
              !local.message && <p className="text-violet-200/70">Loading the video from your media server…</p>
            ) : m.local_key ? (
              <p className="text-violet-200/70">A local file was attached on another device or before a reload. Select it again to play it here.</p>
            ) : (
              <p className="text-violet-200/70">Attach the video or audio file from this device to play it alongside the transcript. It stays local.</p>
            )}
            <label className="block text-violet-200/70">
              <span className="sr-only">Select local video or audio file</span>
              <input type="file" accept={MEDIA_ACCEPT} onChange={(e) => { const f = e.target.files?.[0]; if (f) void local.attach(f); }}
                className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-violet-500/20 file:px-3 file:py-2 file:text-violet-100" />
            </label>
            {local.message && <p role="alert" className="text-amber-200/90">{local.message}</p>}
          </div>
        )}
      </div>

      <LessonAudioPanel mediaId={m.id} fromServer={!!serverEpisodeId(m.local_key)} />

      <div className="space-y-2">
        <div role="tablist" aria-label="Viewing mode" className="flex flex-wrap gap-2">
          {MODES.map((md) => (
            <button key={md.id} role="tab" aria-selected={mode === md.id} type="button" onClick={() => setMode(md.id)}
              className={`rounded-xl px-3 py-1.5 text-sm transition ${mode === md.id ? 'bg-violet-500 text-white' : 'bg-white/5 text-violet-200/80 hover:bg-white/10'}`}>
              {md.label} <span className="text-xs opacity-70">{md.ja}</span>
            </button>
          ))}
        </div>
        <p className="text-xs text-violet-200/60">{MODES.find((x) => x.id === mode)!.blurb}</p>
        {mode === 'learning' && <p className="text-xs text-violet-200/40">Learning mode writes words in kana until you read them well in reviews; kanji come in gradually. Switch to native to see the subtitles as written.</p>}
        {(mode === 'learning' || mode === 'challenge') && !hasVideo && segments.length > 0 && (
          <p className="text-xs text-violet-200/40">Attach the video to see these subtitles over the picture; the transcript below uses the same mode.</p>
        )}
        {mode === 'listening' && !hasVideo && <p className="text-xs text-amber-200/80">Listening mode needs the video or audio file attached above.</p>}
        {m.translation_source && segments.some((s) => s.translation) && (
          <label className="flex items-center gap-2 text-sm text-violet-200/80">
            <input type="checkbox" checked={showEnglish} onChange={(e) => setShowEnglish(e.target.checked)} />
            Show English under each line
            <span className="text-xs text-violet-200/40">({m.translation_source}; adapted subtitles, not word-for-word)</span>
          </label>
        )}
      </div>

      {segments.length === 0 ? (
        <p className="text-sm text-violet-200/60">No transcript lines.</p>
      ) : !showTranscript ? (
        <button type="button" onClick={() => setShowListeningTranscript(true)} className="rounded-lg border border-white/10 px-3 py-2 text-sm text-violet-200/80 hover:bg-white/5">
          Reveal transcript
        </button>
      ) : (
        <ol className="divide-y divide-white/5 rounded-2xl border border-white/5 bg-[#14111c]" aria-label="Transcript">
          {segments.map((s) => {
            const isActive = active.some((a) => a.id === s.id);
            const dialogue = isDialogueSegment(s);
            const hidden = mode === 'challenge' && allKnown(s) && !revealed.has(s.idx);
            return (
              <li key={s.id} className={`flex items-start gap-3 px-3 py-2 ${isActive ? 'bg-violet-500/10' : ''}`}>
                <button type="button" disabled={!hasVideo || s.start_ms === null} onClick={() => seek(s)}
                  className="w-14 shrink-0 pt-1 text-left text-xs tabular-nums text-violet-300/70 enabled:hover:text-violet-200 disabled:cursor-default"
                  aria-label={s.start_ms !== null ? `Jump to ${formatTimestamp(s.start_ms)}` : `Line ${s.idx + 1}`}>
                  {s.start_ms !== null ? formatTimestamp(s.start_ms) : `#${s.idx + 1}`}
                </button>
                <div className={`min-w-0 flex-1 whitespace-pre-line text-lg leading-relaxed ${dialogue ? '' : 'text-sm italic text-violet-200/40'}`}
                  onClick={() => hasVideo && seek(s)}>
                  {s.speaker && <span className="mr-2 text-xs not-italic text-violet-300/60">{s.speaker}</span>}
                  {hidden ? (
                    <button type="button" className="text-sm text-violet-200/30 hover:text-violet-200/60"
                      onClick={(e) => { e.stopPropagation(); setRevealed(new Set(revealed).add(s.idx)); }}>
                      known line hidden · show
                    </button>
                  ) : (
                    <TokenText tokens={s.tokens} known={known} learning={mode === 'learning'} script={mode === 'learning' ? script : undefined} onToken={setSelected} />
                  )}
                  {showEnglish && s.translation && !hidden && (
                    <p lang="en" className="mt-0.5 text-sm text-violet-200/60">{s.translation}</p>
                  )}
                </div>
                {hasVideo && s.start_ms !== null && (
                  <button type="button" onClick={() => seek(s, true)} className="shrink-0 rounded-md px-2 py-1 text-xs text-violet-300/70 hover:bg-white/5" aria-label="Replay this line">
                    ↻ replay
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      )}

      <div className="space-y-2">
        <h2 className="text-lg font-medium">Suggested learning clips</h2>
        <p className="text-xs text-violet-200/50">
          3–10 s of dialogue with mostly known words and 1–3 new ones (estimated). Playing seeks the attached file; to save a clip file,
          run <code>shizen-media clip</code> locally (see scripts/media).
        </p>
        {clips.length === 0 ? (
          <p className="text-sm text-violet-200/60">{lexicon.length === 0 ? 'Needs the SHIZEN vocabulary list (not loaded yet).' : 'No lines fit yet.'}</p>
        ) : (
          <ul className="space-y-2">
            {clips.map((c) => (
              <li key={c.start_ms} className="flex items-start gap-3 rounded-xl bg-[#14111c] p-3 text-sm">
                <span className="w-24 shrink-0 tabular-nums text-violet-300/70">{formatTimestamp(c.start_ms)}–{formatTimestamp(c.end_ms)}</span>
                <span className="flex-1 whitespace-pre-line">{c.text}</span>
                {hasVideo && <button type="button" onClick={() => seekRange(c.start_ms, c.end_ms)} className="rounded-md bg-violet-500/20 px-2 py-1 text-xs hover:bg-violet-500/30">Play</button>}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap gap-3 border-t border-white/5 pt-4 text-sm">
        {lexicon.length > 0 && segments.length > 0 && (
          <button type="button" disabled={relinking} onClick={() => void relink()} className="rounded-lg border border-white/10 px-3 py-2 text-violet-200/80 hover:bg-white/5 disabled:opacity-50">
            {relinking ? 'Re-linking…' : 'Re-link words with the current vocabulary list'}
          </button>
        )}
        <label className="cursor-pointer rounded-lg border border-white/10 px-3 py-2 text-violet-200/80 hover:bg-white/5">
          Replace transcript… <span className="text-violet-200/50">(.shizen.json from generated/bundles/ links best)</span>
          <input type="file" accept={TRANSCRIPT_ACCEPT} className="sr-only" onChange={(e) => { void replace(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        <button type="button" onClick={() => void remove()} className="rounded-lg border border-rose-400/30 px-3 py-2 text-rose-200/80 hover:bg-rose-500/10">
          Remove from library
        </button>
      </div>

      {replaceNote && <p role="status" className="text-sm text-violet-200/70">{replaceNote}</p>}
      {segments.length > 0 && !segments.some((s) => s.source_tokens?.length) && (
        <p className="text-xs text-violet-200/50">
          This transcript can't re-link itself when SHIZEN's word list grows. Replace it once with the episode's
          .shizen.json from generated/bundles/ and it will from then on.
        </p>
      )}

      {selected && (
        <div role="dialog" aria-label="Word details" className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-xl rounded-t-2xl border border-violet-400/20 bg-[#1b1726] p-4 shadow-2xl sm:bottom-4 sm:rounded-2xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-2xl">{selected.surface}</p>
              {selected.reading && selected.reading !== selected.surface && <p className="text-sm text-violet-200/70">{selected.reading}</p>}
            </div>
            <button type="button" onClick={() => setSelected(null)} className="rounded-md px-2 py-1 text-sm text-violet-200/70 hover:bg-white/5" aria-label="Close">✕</button>
          </div>
          {selectedEntry ? (
            <div className="mt-2 space-y-1 text-sm">
              <p className="text-violet-200/60">Dictionary form: {selectedEntry.written}{selectedEntry.reading !== selectedEntry.written ? ` (${selectedEntry.reading})` : ''}</p>
              {selectedEntry.meanings?.length ? <p>{selectedEntry.meanings.join('; ')}</p> : <p className="text-violet-200/50">No meaning recorded.</p>}
              <p className="text-xs text-violet-300/80">{known.has(selectedEntry.id) ? 'You know this word.' : 'New for you.'} Link found by approximate matching; it can be wrong for homophones.</p>
            </div>
          ) : selected.gloss ? (
            <div className="mt-2"><GlossView gloss={selected.gloss} dark /></div>
          ) : (
            <p className="mt-2 text-sm text-violet-200/60">Not in the SHIZEN vocabulary list{lexicon.length === 0 ? ' (no list loaded yet)' : ''}, and this transcript has no dictionary meaning for it.</p>
          )}
        </div>
      )}
    </section>
  );
}
