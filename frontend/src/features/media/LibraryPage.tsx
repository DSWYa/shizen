import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import type { MediaRow, MediaType } from '@shizen/engine';
import { Artwork } from './Artwork';
import { useMediaList } from './data';
import {
  COVERAGE_CAPTION, DIFFICULTY_LABEL, MEDIA_TYPES, STATUSES, difficultyBand, pct, statusLabel, transcriptLabel, typeLabel,
  type DifficultyBand,
} from './labels';

const selectCls = 'rounded-lg border border-white/10 bg-[#17141f] px-3 py-2 text-sm text-violet-50 focus:border-violet-400 focus:outline-none';

function MediaCard({ m }: { m: MediaRow }) {
  return (
    <Link
      to={`/media/${m.id}`}
      className="group flex w-full flex-col overflow-hidden rounded-2xl border border-white/5 bg-[#14111c] transition hover:border-violet-400/40 hover:bg-[#1a1624] focus-visible:outline-2 focus-visible:outline-violet-400"
    >
      <div className="aspect-[8/11] w-full overflow-hidden bg-black/40">
        <Artwork title={m.title} url={m.artwork_url} />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <h2 className="line-clamp-2 font-medium leading-snug text-violet-50">{m.title}</h2>
        <p className="text-xs text-violet-200/60">
          {typeLabel(m.media_type)}{m.part_label ? ` · ${m.part_label}` : ''} · {statusLabel(m.status)}
        </p>
        <p className="text-xs text-violet-200/60">{transcriptLabel(m.transcript_format)}</p>
        <div className="mt-auto pt-1">
          {m.stats ? (
            <>
              <p className="text-sm font-semibold text-violet-300">{pct(m.stats.estimatedCoverage)}</p>
              <p className="text-[11px] leading-tight text-violet-200/50">{COVERAGE_CAPTION}</p>
            </>
          ) : (
            <p className="text-[11px] leading-tight text-violet-200/50">Coverage not estimated yet</p>
          )}
        </div>
      </div>
    </Link>
  );
}

export function LibraryPage() {
  const media = useMediaList();
  const [type, setType] = useState<MediaType | 'all'>('all');
  const [status, setStatus] = useState<MediaRow['status'] | 'all'>('all');
  const [difficulty, setDifficulty] = useState<DifficultyBand | 'all'>('all');

  const filtered = useMemo(
    () => (media ?? []).filter((m) =>
      (type === 'all' || m.media_type === type) &&
      (status === 'all' || m.status === status) &&
      (difficulty === 'all' || difficultyBand(m.stats) === difficulty)),
    [media, type, status, difficulty],
  );

  return (
    <section className="mx-auto max-w-6xl space-y-6 text-violet-50">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Media <span className="ml-1 text-lg font-normal text-violet-300/70">メディア</span></h1>
          <p className="text-sm text-violet-200/60">Shows, films, podcasts and videos you study with their Japanese subtitles.</p>
        </div>
        <Link to="/media/add" className="rounded-xl bg-violet-500 px-4 py-2 text-sm font-medium text-white shadow-lg shadow-violet-900/40 hover:bg-violet-400">
          Add media
        </Link>
      </header>

      {media === undefined ? (
        <p className="text-sm text-violet-200/60">Loading library…</p>
      ) : media.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-violet-400/30 bg-[#14111c] p-8 text-center">
          <p className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-violet-400/30 font-serif text-2xl text-violet-300" aria-hidden>映</p>
          <h2 className="mt-3 text-lg font-medium">Your media library is empty</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-violet-200/70">
            Add something you have legal access to by importing its Japanese subtitle file (SRT, VTT, ASS) or a transcript.
            SHIZEN doesn't stream or download media, and video files you attach stay on this device.
          </p>
          <Link to="/media/add" className="mt-5 inline-block rounded-xl bg-violet-500 px-4 py-2 text-sm font-medium text-white hover:bg-violet-400">
            Add your first media
          </Link>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-3" role="group" aria-label="Filters">
            <label className="flex items-center gap-2 text-sm text-violet-200/70">Type
              <select className={selectCls} value={type} onChange={(e) => setType(e.target.value as MediaType | 'all')}>
                <option value="all">All</option>
                {MEDIA_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm text-violet-200/70">Status
              <select className={selectCls} value={status} onChange={(e) => setStatus(e.target.value as MediaRow['status'] | 'all')}>
                <option value="all">All</option>
                {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm text-violet-200/70">Difficulty
              <select className={selectCls} value={difficulty} onChange={(e) => setDifficulty(e.target.value as DifficultyBand | 'all')}>
                <option value="all">All</option>
                {(Object.keys(DIFFICULTY_LABEL) as DifficultyBand[]).map((d) => <option key={d} value={d}>{DIFFICULTY_LABEL[d]}</option>)}
              </select>
            </label>
          </div>
          {filtered.length === 0 ? (
            <p className="text-sm text-violet-200/60">Nothing matches these filters.</p>
          ) : (
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {filtered.map((m) => <li key={m.id} className="flex"><MediaCard m={m} /></li>)}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
