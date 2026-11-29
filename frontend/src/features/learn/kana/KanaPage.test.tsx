import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { db } from '../../../services/db';
import { KanaPage } from './KanaPage';
import { setKanaFlag } from './kana-repo';

const renderPage = () => render(<MemoryRouter><KanaPage /></MemoryRouter>);

describe('KanaPage', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  it('shows the hiragana chart and a first session of new kana', async () => {
    renderPage();
    expect(await screen.findByText(/5 to write/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^ぬ nu, Not practised/ })).toBeInTheDocument();
  });

  it('marking a kana as hard puts it first, and unmarking leaves nothing behind', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Mark ones you find hard' }));
    await user.click(screen.getByRole('button', { name: /^ぬ nu/ }));
    await waitFor(async () => expect(await db.review_schedule.count()).toBe(1));
    expect(await screen.findByText(/1 you marked hard/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^ぬ nu, Marked hard/ }));
    await waitFor(async () => {
      const rows = await db.review_schedule.toArray();
      expect(rows.every((r) => r.deleted_at)).toBe(true);
    });
  });

  it('a forgotten kana is revealed, saved as an attempt and scheduled for handwriting only', async () => {
    const user = userEvent.setup();
    await setKanaFlag('kana:ぬ', true);
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Start writing' }));
    expect(screen.getByText('nu')).toBeInTheDocument();
    // Nothing drawn yet: only "Didn't know" is available after revealing.
    await user.click(screen.getByRole('button', { name: "I don't remember" }));
    expect(screen.getByRole('button', { name: /Got it/ })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: /Didn't know/ }));
    await waitFor(async () => {
      const [attempt] = await db.handwriting_attempts.toArray();
      expect(attempt).toMatchObject({ kana_id: 'kana:ぬ', prompt: 'nu', self_grade: 'again', strokes: null });
      const events = await db.review_events.toArray();
      expect(events.map((e) => [e.item_id, e.skill, e.errors])).toEqual([['kana:ぬ', 'handwriting', ['kana_shape']]]);
    });
    // Recognition is untouched: no 'reading' row was created for ぬ.
    const rows = await db.review_schedule.toArray();
    expect(rows.filter((r) => !r.deleted_at).map((r) => r.skill)).toEqual(['handwriting']);
  });
});
