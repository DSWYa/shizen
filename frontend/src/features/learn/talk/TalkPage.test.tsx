import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { db } from '../../../services/db';
import { showSlots } from './slots';
import { TalkPage } from './TalkPage';

const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/learn/talk" element={<TalkPage />} />
        <Route path="/learn/talk/:scenarioId" element={<TalkPage />} />
      </Routes>
    </MemoryRouter>,
  );

describe('showSlots', () => {
  it('renders answer slots readably', () => {
    expect(showSlots('はじめまして。{name}です。')).toBe('はじめまして。〈your name〉です。');
  });
});

describe('TalkPage', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  it('lists the scenarios', async () => {
    renderAt('/learn/talk');
    expect(await screen.findByText('Ordering at a ramen shop')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Start' }).length).toBeGreaterThanOrEqual(5);
  });

  it('plays a first meeting: accepts a slot answer, explains alternatives, saves the transcript', async () => {
    const user = userEvent.setup();
    renderAt('/learn/talk/first-meeting');
    expect(await screen.findByText('はじめまして。さとうです。' /* kana first: a new learner reads no kanji yet */)).toBeInTheDocument();
    const input = await screen.findByRole('textbox', { name: 'Your reply in Japanese' });
    await user.type(input, 'はじめまして。ジョーです。');
    await user.click(screen.getByRole('button', { name: 'Reply' }));
    expect(await screen.findByText('✓ That works.')).toBeInTheDocument();
    expect(screen.getByText('Other natural ways to say it')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('どちらからですか。')).toBeInTheDocument();
    await waitFor(async () => {
      const [session] = await db.conversation_sessions.toArray();
      expect(session?.scenario_id).toBe('sc:first-meeting');
      expect(session?.turns.filter((t) => t.speaker === 'learner')).toEqual([
        { speaker: 'learner', text: 'はじめまして。ジョーです。', ok: true, note: '' },
      ]);
    });
  });

  it('an unexpected reply can be retried, counted by the learner, or moved past', async () => {
    const user = userEvent.setup();
    renderAt('/learn/talk/ramen-shop');
    const input = await screen.findByRole('textbox', { name: 'Your reply in Japanese' });
    await user.type(input, 'ラーメンが好きです');
    await user.click(screen.getByRole('button', { name: 'Reply' }));
    expect(await screen.findByText('Not quite what SHIZEN expected.')).toBeInTheDocument();
    expect(screen.getByText('Ways to say it')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mine works, count it' }));
    await waitFor(async () => {
      const [session] = await db.conversation_sessions.toArray();
      const learner = session?.turns.filter((t) => t.speaker === 'learner') ?? [];
      expect(learner[0]).toMatchObject({ ok: true, note: 'counted by you' });
    });
  });

  it('"Show me how" reveals the accepted phrasings and marks the reply as hinted', async () => {
    const user = userEvent.setup();
    renderAt('/learn/talk/ramen-shop');
    await user.click(await screen.findByRole('button', { name: 'Show me how' }));
    expect(screen.getByText('ひとりです。')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Your reply in Japanese' }), 'ひとりです');
    await user.click(screen.getByRole('button', { name: 'Reply' }));
    await user.click(await screen.findByRole('button', { name: 'Continue' }));
    await waitFor(async () => {
      const [session] = await db.conversation_sessions.toArray();
      expect(session?.turns.find((t) => t.speaker === 'learner')).toMatchObject({ ok: true, note: 'after hint' });
    });
  });
});
