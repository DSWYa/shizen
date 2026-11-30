import type { DailyMode } from '@shizen/engine';
import { useEffect, useId, useRef, useState } from 'react';
import { DAILY_MODES } from '../../app/daily-modes';
import { Card, cx, Icon, LoadingText, PageHeader, SectionHeader, Skeleton } from '../../components';
import { usePreferences } from '../../hooks/use-preferences';
import { Field, Slider, Switch } from './controls';
import { DICTIONARY_CREDIT } from '../media/dictionary-credit';
import { MediaServerSection } from './MediaServerSection';

/** Interests from the learner profile in the brief. Values are stored as-is in user_preferences.interests. */
const INTERESTS = [
  { value: 'anime', label: 'Anime', ja: 'アニメ' },
  { value: 'manga', label: 'Manga', ja: '漫画' },
  { value: 'gaming', label: 'Gaming', ja: 'ゲーム' },
  { value: 'tech', label: 'Computers and tech', ja: 'IT' },
  { value: 'music', label: 'Music', ja: '音楽' },
  { value: 'daily-life', label: 'Everyday life in Japan', ja: '日常' },
  { value: 'food', label: 'Food', ja: '食べ物' },
  { value: 'travel', label: 'Travel', ja: '旅行' },
] as const;

const IMMERSION_STEPS = ['English', 'A few labels', 'Some', 'Most', 'Nearly all'];
const immersionLabel = (v: number) => IMMERSION_STEPS[Math.round(v * 4)] ?? 'English';

function ModePicker({ value, onChange }: { value: DailyMode; onChange: (m: DailyMode) => void }) {
  const name = useId();
  return (
    <fieldset>
      <legend className="sr-only">Default lesson size</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {DAILY_MODES.map((m) => {
          const checked = value === m.mode;
          return (
            <label key={m.mode}
              className={cx('relative flex cursor-pointer flex-col rounded-2xl border p-4 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-fuji-400',
                checked ? 'border-fuji-500/80 bg-fuji-900/50' : 'border-sumi-500/80 bg-sumi-850 hover:border-fuji-700')}>
              <input type="radio" name={name} value={m.mode} checked={checked} onChange={() => onChange(m.mode)} className="sr-only" />
              <span className="flex items-center justify-between">
                <span className="font-bold text-washi-50">{m.label}</span>
                <span className={cx('grid size-5 place-items-center rounded-full border', checked ? 'border-fuji-400 bg-fuji-500 text-white' : 'border-sumi-500')}>
                  {checked && <Icon name="check" className="size-3.5" strokeWidth={3} />}
                </span>
              </span>
              <span className="mt-1 text-sm text-washi-400">About {m.minutes} min</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function SavedNote({ stamp }: { stamp: string | undefined }) {
  const [shown, setShown] = useState<string>();
  const seen = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!stamp) return;
    const prev = seen.current;
    seen.current = stamp;
    if (!prev || prev === stamp) return; // first load (or default row creation) isn't a user save
    setShown('Saved');
    const t = setTimeout(() => setShown(undefined), 2000);
    return () => clearTimeout(t);
  }, [stamp]);
  return <p role="status" aria-live="polite" className="h-5 text-sm text-wakatake-300">{shown}</p>;
}

export function Page() {
  const { prefs, update } = usePreferences({ ensure: true });
  const romajiId = useId();
  const immersionId = useId();
  const retentionId = useId();

  return (
    <>
      <PageHeader title="Settings" kanji="設定" description="Changes save automatically on this device." action={<SavedNote stamp={prefs?.updated_at} />} />
      {!prefs ? (
        <Card><LoadingText /><Skeleton className="h-6 w-1/3" /><Skeleton className="mt-4 h-20 w-full" /></Card>
      ) : (
        <div className="grid gap-4 sm:gap-5">
          <Card as="section" aria-labelledby="lessons-title">
            <SectionHeader id="lessons-title" title="Daily lesson" kanji="授業"
              description="The size Home suggests first. You can always pick another on the day." />
            <ModePicker value={prefs.daily_mode} onChange={(daily_mode) => void update({ daily_mode })} />
          </Card>

          <Card as="section" aria-labelledby="interests-title">
            <SectionHeader id="interests-title" title="Interests" kanji="趣味"
              description="Used to pick example media and vocabulary. They won't be forced into every sentence." />
            <ul className="flex flex-wrap gap-2">
              {INTERESTS.map((i) => {
                const on = prefs.interests.includes(i.value);
                return (
                  <li key={i.value}>
                    <button type="button" aria-pressed={on}
                      onClick={() => void update({ interests: on ? prefs.interests.filter((x) => x !== i.value) : [...prefs.interests, i.value] })}
                      className={cx('inline-flex h-11 items-center gap-2 rounded-full border px-4 text-sm transition-colors',
                        on ? 'border-fuji-500/80 bg-fuji-900/60 text-washi-50' : 'border-sumi-500 bg-sumi-850 text-washi-300 hover:border-fuji-700')}>
                      {on && <Icon name="check" className="size-4 text-fuji-300" strokeWidth={2.5} />}
                      {i.label}
                      <span lang="ja" aria-hidden="true" className="text-xs text-washi-500">{i.ja}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card as="section" aria-labelledby="display-title">
            <SectionHeader id="display-title" title="Reading and display" kanji="表示" />
            <div className="divide-y divide-sumi-600/60">
              <Field label="Show romaji" htmlFor={romajiId}
                help="Adds Latin spelling under Japanese in lessons. Off by default, since you already read kana.">
                <Switch id={romajiId} label="Show romaji" checked={prefs.show_romaji} onChange={(show_romaji) => void update({ show_romaji })} />
              </Field>
              <Field label="Japanese in the interface" htmlFor={immersionId}
                help="How many labels and instructions switch to Japanese you already know, with tap to translate. The setting is saved now; the immersion interface itself isn't built yet.">
                <Slider id={immersionId} label="Japanese in the interface" min={0} max={1} step={0.25} value={prefs.immersion_level}
                  format={immersionLabel} onCommit={(immersion_level) => void update({ immersion_level })} />
              </Field>
            </div>
          </Card>

          <Card as="section" aria-labelledby="reviews-title">
            <SectionHeader id="reviews-title" title="Reviews" kanji="復習" />
            <Field label="Target recall rate" htmlFor={retentionId}
              help="How often you want to remember an item when it comes up. Higher means more frequent reviews; 90% is a good balance.">
              <Slider id={retentionId} label="Target recall rate" min={0.8} max={0.97} step={0.01} value={prefs.desired_retention}
                format={(v) => `${Math.round(v * 100)}%`} onCommit={(desired_retention) => void update({ desired_retention })} />
            </Field>
          </Card>

          <MediaServerSection />

          <Card as="section" tone="quiet" aria-labelledby="data-title">
            <SectionHeader id="data-title" title="Your data" kanji="記録" />
            <p className="max-w-prose text-sm leading-relaxed text-washi-400">
              Everything is stored in this browser first. Sign in (Account) to sync it to your private account and
              between devices; the Account page also has a JSON backup download. Without signing in or a backup,
              clearing this site's browser data would erase your progress.
            </p>
          </Card>

          <Card as="section" tone="quiet" aria-labelledby="sources-title">
            <SectionHeader id="sources-title" title="Sources and licences" kanji="出典" />
            <ul className="max-w-prose list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-washi-400">
              <li>
                Lessons, example sentences and scenarios are written for SHIZEN. Example sentences are generated, not
                quotes, and haven't been reviewed by a native speaker yet.
              </li>
              <li>
                Word meanings in your media come from{' '}
                <a className="underline" href={DICTIONARY_CREDIT.url} target="_blank" rel="noreferrer">{DICTIONARY_CREDIT.text}</a>
                {' '}(JSON edition by the jmdict-simplified project). They are added on your PC by the media tool and
                stay with your own imports.
              </li>
              <li>Transcripts, translations and clips come from the media files and subtitles you import yourself.</li>
            </ul>
          </Card>
        </div>
      )}
    </>
  );
}
