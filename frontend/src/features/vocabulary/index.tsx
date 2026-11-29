import type { ReviewScheduleRow, UserVocabularyRow } from '@shizen/engine';
import { useLiveQuery } from 'dexie-react-hooks';
import { useId, useMemo, useState } from 'react';
import { Card, EmptyState, Icon, LoadingText, PageHeader, Skeleton, TabPanel, Tabs } from '../../components';
import { useAllVocabulary } from '../../hooks/use-learning-data';
import { lookupVocabulary } from '../../hooks/vocabulary-content';
import { db } from '../../services/db';
import { VocabEntry } from './VocabEntry';

type Filter = 'all' | 'learning' | 'known' | 'introduced';

const matches = (row: UserVocabularyRow, q: string) => {
  if (!q) return true;
  const item = lookupVocabulary(row.item_id);
  const hay = [row.item_id, item?.written, item?.reading, ...(item?.meanings ?? []), row.notes ?? ''].join(' ').toLowerCase();
  return hay.includes(q);
};

export function Page() {
  const rows = useAllVocabulary();
  const schedule = useLiveQuery(async () => {
    const all = await db.review_schedule.filter((r) => !r.deleted_at).toArray();
    const byItem = new Map<string, ReviewScheduleRow[]>();
    for (const r of all) byItem.set(r.item_id, [...(byItem.get(r.item_id) ?? []), r]);
    return byItem;
  }, []);
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const tabsId = useId();
  const searchId = useId();

  const met = useMemo(() => rows?.filter((r) => r.status !== 'unseen' && r.status !== 'ignored'), [rows]);
  const q = query.trim().toLowerCase();
  const visible = met?.filter((r) => (filter === 'all' || r.status === filter) && matches(r, q));
  const count = (f: Filter) => met?.filter((r) => f === 'all' || r.status === f).length ?? 0;

  return (
    <>
      <PageHeader title="Vocabulary" kanji="言葉" description="Every word you've met, with how well you know it in each skill." />
      {met === undefined ? (
        <Card><LoadingText /><Skeleton className="h-6 w-1/2" /><Skeleton className="mt-4 h-6 w-2/3" /></Card>
      ) : met.length === 0 ? (
        <Card tone="quiet">
          <EmptyState glyph="語" title="No words yet">
            Words appear here as you meet them in lessons and media. Each one shows its reading, meaning, register
            (casual, polite and so on) and how well you know it for reading, listening and speaking.
          </EmptyState>
        </Card>
      ) : (
        <Card padding="none">
          <div className="flex flex-col gap-3 border-b border-sumi-600/70 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <Tabs idBase={tabsId} label="Filter by status" value={filter} onChange={setFilter}
              items={[
                { key: 'all', label: 'All', count: count('all') },
                { key: 'learning', label: 'Learning', count: count('learning') },
                { key: 'known', label: 'Known', count: count('known') },
                { key: 'introduced', label: 'Introduced', count: count('introduced') },
              ]} />
            <div className="relative sm:w-64">
              <label htmlFor={searchId} className="sr-only">Search vocabulary</label>
              <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-washi-500" />
              <input id={searchId} type="search" value={query} onChange={(e) => setQuery(e.target.value)}
                placeholder="Search word, reading or meaning"
                className="h-11 w-full rounded-(--radius-control) border border-sumi-500 bg-sumi-850 pr-3 pl-9 text-[0.9375rem] text-washi-50 placeholder:text-washi-500 focus:border-fuji-500 focus:outline-none" />
            </div>
          </div>
          <TabPanel idBase={tabsId} tabKey={filter} className="px-4 sm:px-5">
            {visible!.length === 0 ? (
              <p className="py-8 text-center text-sm text-washi-400">No words match{q ? ` "${query.trim()}"` : ''}.</p>
            ) : (
              <ul className="divide-y divide-sumi-600/60">
                {visible!.map((r) => (
                  <li key={r.id}>
                    <VocabEntry row={r} item={lookupVocabulary(r.item_id)} schedule={schedule?.get(r.item_id)} />
                  </li>
                ))}
              </ul>
            )}
          </TabPanel>
        </Card>
      )}
    </>
  );
}
