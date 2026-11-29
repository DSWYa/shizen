import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import type { MediaRow, MediaType } from '@shizen/engine';
import { formatTimestamp } from '@shizen/engine/media/index';
import { prepareImport, readFileText, saveImport, TRANSCRIPT_ACCEPT, type PreparedImport } from './import';
import { MEDIA_TYPES, STATUSES } from './labels';
import { useKnownSet, useLexicon } from './lexicon';
import { attachFile, MEDIA_ACCEPT, newLocalKey, pickMediaWithHandle, supportsFileHandles } from './local-files';

const inputCls = 'w-full rounded-lg border border-white/10 bg-[#17141f] px-3 py-2 text-violet-50 placeholder:text-violet-200/30 focus:border-violet-400 focus:outline-none';
const labelCls = 'block space-y-1 text-sm text-violet-200/80';

function titleFromFile(name: string): string {
  return name.replace(/\.shizen\.json$/i, '').replace(/\.[^.]+$/, '').replace(/\.(ja|jp|jpn)$/i, '').replace(/[._]+/g, ' ').trim();
}

export function AddMediaPage() {
  const navigate = useNavigate();
  const { lexicon, ready } = useLexicon();
  const known = useKnownSet();
  const [title, setTitle] = useState('');
  const [mediaType, setMediaType] = useState<MediaType>('anime');
  const [partLabel, setPartLabel] = useState('');
  const [artworkUrl, setArtworkUrl] = useState('');
  const [status, setStatus] = useState<MediaRow['status']>('in_progress');
  const [raw, setRaw] = useState<{ text: string; name: string } | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  // Re-run when the lexicon finishes loading so links are never computed against an empty list by accident.
  const result = useMemo(() => (raw ? prepareImport(raw.text, raw.name, lexicon) : null), [raw, lexicon]);
  const prepared: PreparedImport | null = result && !('error' in result) ? result : null;
  const parseError = readError ?? (result && 'error' in result ? result.error : null);
  const [mediaFile, setMediaFile] = useState<{ file: File; handle?: FileSystemFileHandle } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  async function onTranscript(file: File | undefined) {
    setRaw(null);
    setReadError(null);
    if (!file) return;
    try {
      setRaw({ text: await readFileText(file), name: file.name });
      if (!title.trim()) setTitle(titleFromFile(file.name));
    } catch (e) {
      setReadError(`Couldn't read this file: ${(e as Error).message}`);
    }
  }

  async function onPickWithHandle() {
    const picked = await pickMediaWithHandle();
    if (picked) setMediaFile(picked);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setSaveError(null);
    try {
      const localKey = mediaFile ? newLocalKey() : null;
      const id = await saveImport({ title, mediaType, partLabel, artworkUrl, status, localKey }, prepared, lexicon, known);
      if (mediaFile && localKey) await attachFile(localKey, mediaFile.file, mediaFile.handle);
      navigate(`/media/${id}`);
    } catch (err) {
      setSaveError(`Saving failed: ${(err as Error).message}`);
      setSaving(false);
    }
  }

  const dialogueCount = prepared?.segments.filter((s) => !s.nonDialogue).length ?? 0;
  const timed = prepared?.segments.some((s) => s.start_ms !== null) ?? false;
  const linkedCount = prepared?.segments.reduce((n, s) => n + s.tokens.filter((t) => t.vocabId).length, 0) ?? 0;

  return (
    <section className="mx-auto max-w-2xl space-y-6 text-violet-50">
      <header>
        <Link to="/media" className="text-sm text-violet-300 hover:underline">← Library</Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Add media</h1>
        <p className="text-sm text-violet-200/60">
          Import Japanese subtitles or a transcript for something you can legally watch or listen to.
          Files are read in your browser; nothing is uploaded except the transcript text, which syncs to your account.
        </p>
      </header>

      <form onSubmit={onSubmit} className="space-y-5 rounded-2xl border border-white/5 bg-[#14111c] p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={`${labelCls} sm:col-span-2`}>
            <span>Title</span>
            <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="e.g. 日常系アニメ" />
          </label>
          <label className={labelCls}>
            <span>Type</span>
            <select className={inputCls} value={mediaType} onChange={(e) => setMediaType(e.target.value as MediaType)}>
              {MEDIA_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          <label className={labelCls}>
            <span>Episode / part (optional)</span>
            <input className={inputCls} value={partLabel} onChange={(e) => setPartLabel(e.target.value)} placeholder="S1E3, Ch. 12…" />
          </label>
          <label className={labelCls}>
            <span>Status</span>
            <select className={inputCls} value={status} onChange={(e) => setStatus(e.target.value as MediaRow['status'])}>
              {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </label>
          <label className={labelCls}>
            <span>Artwork URL (optional)</span>
            <input className={inputCls} type="url" value={artworkUrl} onChange={(e) => setArtworkUrl(e.target.value)} placeholder="https://…" />
          </label>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-violet-100">Subtitles or transcript</legend>
          <label className={labelCls}>
            <span>Subtitle or transcript file</span>
            <input
              type="file"
              accept={TRANSCRIPT_ACCEPT}
              onChange={(e) => void onTranscript(e.target.files?.[0])}
              className="block w-full text-sm text-violet-200/70 file:mr-3 file:rounded-lg file:border-0 file:bg-violet-500/20 file:px-3 file:py-2 file:text-violet-100 hover:file:bg-violet-500/30"
            />
          </label>
          <p className="text-xs text-violet-200/50">
            SRT, VTT, ASS/SSA, plain text (split into sentences), or a <code>.shizen.json</code> bundle from <code>scripts/media</code> (SudachiPy-tokenised).
          </p>
          {parseError && <p role="alert" className="text-sm text-rose-300">{parseError}</p>}
          {prepared && (
            <div className="space-y-2 rounded-xl bg-black/30 p-3 text-sm" data-testid="import-preview">
              <p>
                <span className="font-medium">{prepared.segments.length} lines</span> read as {prepared.transcriptFormat.toUpperCase()}
                {' · '}{dialogueCount} with dialogue{timed ? '' : ' · no timings (plain text)'}
              </p>
              {prepared.machineTranscript && (
                <p className="text-amber-200/90">Machine transcript (speech recognition): it may contain errors or lines that were never said.</p>
              )}
              <p className="text-xs text-violet-200/60">
                Linked with the {prepared.linkedWith}.{' '}
                {ready && lexicon.length === 0
                  ? 'No SHIZEN vocabulary list is loaded yet, so words are not linked and coverage can’t be estimated.'
                  : `${linkedCount} word occurrences linked to SHIZEN vocabulary.`}
              </p>
              {prepared.warnings.map((w) => <p key={w} className="text-xs text-amber-200/80">{w}</p>)}
              <ol className="space-y-1 border-t border-white/5 pt-2 font-[system-ui] text-violet-100/90">
                {prepared.segments.slice(0, 5).map((s) => (
                  <li key={s.idx} className="flex gap-2">
                    <span className="w-12 shrink-0 text-xs tabular-nums text-violet-300/60">{s.start_ms !== null ? formatTimestamp(s.start_ms) : `#${s.idx + 1}`}</span>
                    <span className={`whitespace-pre-line ${s.nonDialogue ? 'italic text-violet-200/40' : ''}`}>{s.speaker ? `${s.speaker}: ` : ''}{s.text}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-violet-100">Video or audio file (optional)</legend>
          <p className="text-xs text-violet-200/60">
            Attach a file you have on this device to play it next to the transcript. It is never uploaded or copied.
            {supportsFileHandles()
              ? ' This browser can remember the file, so after a reload you can reopen it with one click.'
              : ' This browser can’t remember local files: after a reload, or on another device, you’ll select it again.'}
          </p>
          {supportsFileHandles() ? (
            <button type="button" onClick={() => void onPickWithHandle()} className="rounded-lg border border-violet-400/40 px-3 py-2 text-sm text-violet-100 hover:bg-violet-500/10">
              Choose video/audio file
            </button>
          ) : (
            <label className={labelCls}>
              <span className="sr-only">Video or audio file</span>
              <input
                type="file"
                accept={MEDIA_ACCEPT}
                onChange={(e) => { const f = e.target.files?.[0]; setMediaFile(f ? { file: f } : null); }}
                className="block w-full text-sm text-violet-200/70 file:mr-3 file:rounded-lg file:border-0 file:bg-violet-500/20 file:px-3 file:py-2 file:text-violet-100"
              />
            </label>
          )}
          {mediaFile && <p className="text-xs text-violet-200/70">Attached: {mediaFile.file.name} ({(mediaFile.file.size / 1e6).toFixed(1)} MB)</p>}
        </fieldset>

        {saveError && <p role="alert" className="text-sm text-rose-300">{saveError}</p>}
        <div className="flex items-center gap-3">
          <button type="submit" disabled={saving || !title.trim()} className="rounded-xl bg-violet-500 px-4 py-2 text-sm font-medium text-white hover:bg-violet-400 disabled:opacity-50">
            {saving ? 'Saving…' : 'Save to library'}
          </button>
          {!prepared && <span className="text-xs text-violet-200/50">You can save without a transcript (adding one to an existing entry isn’t built yet).</span>}
        </div>
      </form>
    </section>
  );
}
