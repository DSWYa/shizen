import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';
import { LEXICON_FIXTURE, SRT_FIXTURE } from '@shizen/engine/media/fixtures/subtitles';
import { db } from '../../services/db';
import { Page } from './index';
import { setLexiconForTests } from './lexicon';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/media/*" element={<Page />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(async () => {
  await Promise.all([db.media.clear(), db.media_segments.clear(), db.outbox.clear(), db.user_vocabulary.clear()]);
});
afterEach(() => {
  cleanup();
  setLexiconForTests(null);
});

describe('media library', () => {
  it('shows an honest empty state', async () => {
    renderAt('/media');
    expect(await screen.findByText('Your media library is empty')).toBeInTheDocument();
    expect(screen.getByText(/doesn't stream or download media/)).toBeInTheDocument();
  });

  it('imports an SRT fixture into IndexedDB via putRow and shows it', async () => {
    setLexiconForTests(LEXICON_FIXTURE);
    renderAt('/media/add');
    const file = new File([SRT_FIXTURE], 'test-show.ja.srt', { type: 'application/x-subrip' });
    fireEvent.change(screen.getByLabelText('Subtitle or transcript file'), { target: { files: [file] } });

    const preview = await screen.findByTestId('import-preview');
    expect(preview).toHaveTextContent('4 lines');
    expect(preview).toHaveTextContent('3 with dialogue');
    expect(screen.getByLabelText('Title')).toHaveValue('test-show');

    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'テスト番組' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save to library' }));

    expect(await screen.findByRole('heading', { name: 'テスト番組' })).toBeInTheDocument();
    expect(await db.media.count()).toBe(1);
    const segs = await db.media_segments.toArray();
    expect(segs).toHaveLength(4);
    const media = (await db.media.toArray())[0]!;
    expect(media).toMatchObject({ transcript_format: 'srt', local_key: null, status: 'in_progress' });
    expect(media.stats?.estimatedCoverage).toBe(0); // nothing known yet: an honest 0
    expect(segs.find((s) => s.idx === 1)!.tokens!.some((t) => t.vocabId === 'v:taberu')).toBe(true);
    expect(await db.outbox.count()).toBeGreaterThanOrEqual(5);

    // Transcript is rendered and a token opens its meaning.
    fireEvent.click(await screen.findByRole('button', { name: '食べました' }));
    expect(await screen.findByRole('dialog', { name: 'Word details' })).toHaveTextContent('to eat');
  });

  it('lists imported media with the coverage caption', async () => {
    const { putRow } = await import('../../services/db');
    await putRow('media', {
      id: 'm1', title: '番組', media_type: 'anime', part_label: 'S1E1', series_id: null, artwork_url: null, local_key: null,
      transcript_format: 'vtt', status: 'planned',
      stats: { segmentCount: 3, uniqueVocab: 3, estimatedCoverage: 0.5, newVocabCandidates: [], difficulty: 0.3, computedAt: new Date().toISOString() },
    });
    renderAt('/media');
    expect(await screen.findByText('番組')).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(screen.getByText('estimated vocabulary coverage — not measured comprehension')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'done' } });
    await waitFor(() => expect(screen.getByText('Nothing matches these filters.')).toBeInTheDocument());
  });
});
