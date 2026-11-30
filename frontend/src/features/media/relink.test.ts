import { beforeEach, describe, expect, it } from 'vitest';
import { db, putRow } from '../../services/db';
import { setLexiconForTests } from './lexicon';
import { relinkStoredMedia } from './relink';

const source = [
  { surface: '食べ', reading: 'たべ', lemma: '食べる', lemma_reading: 'たべる', pos: '動詞' },
  { surface: 'た', reading: 'た', lemma: 'た', pos: '助動詞' },
];

describe('relinkStoredMedia', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  it('re-links stored lines from their morphemes when the word list changes, then skips', async () => {
    await putRow('media', { id: 'm1', title: 'Show', media_type: 'anime', part_label: null, series_id: null, artwork_url: null, local_key: null, transcript_format: 'srt', status: 'planned', stats: null });
    await putRow('media_segments', { id: 's1', media_id: 'm1', idx: 0, start_ms: 0, end_ms: 1000, text: '食べた', tokens: [{ surface: '食べた' }], speaker: null, source_tokens: source });
    await putRow('media_segments', { id: 's2', media_id: 'm1', idx: 1, start_ms: 1000, end_ms: 2000, text: '食べた', tokens: [{ surface: '食べた' }], speaker: null });

    setLexiconForTests([{ id: 'v:taberu', written: '食べる', reading: 'たべる', pos: 'verb-ichidan', meanings: ['to eat'] }]);
    const first = await relinkStoredMedia();
    expect(first).toMatchObject({ skipped: false, linesChanged: 1, mediaUpdated: 1, needsReimport: 0 });
    expect((await db.media_segments.get('s1'))!.tokens).toEqual([{ surface: '食べた', reading: 'たべた', vocabId: 'v:taberu' }]);
    expect((await db.media_segments.get('s2'))!.tokens).toEqual([{ surface: '食べた' }]); // no morphemes: untouched
    expect((await db.media.get('m1'))!.stats).not.toBeNull();

    expect((await relinkStoredMedia()).skipped).toBe(true);
    setLexiconForTests(null);
  });
});
