import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { content } from '@shizen/engine/content';
import { planLesson } from '@shizen/engine';
import { db } from '../../services/db';
import { LearnPage } from './LearnPage';
import { segmentPlan } from './segments';
import { itemsUsed } from './items-used';

const renderPage = (url = '/learn?mode=normal') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <LearnPage />
    </MemoryRouter>,
  );

describe('segmentPlan', () => {
  it('groups consecutive exercises into one practice session', () => {
    const plan = planLesson({ content, mode: 'normal', schedule: [] });
    const segs = segmentPlan(plan.steps);
    expect(segs.filter((s) => s.kind === 'practice')).toHaveLength(1);
    const exercises = plan.steps.filter((s) => s.kind === 'exercise').length;
    const practice = segs.find((s) => s.kind === 'practice');
    expect(practice && practice.kind === 'practice' ? practice.tasks.length : 0).toBe(exercises);
  });
});

describe('itemsUsed', () => {
  it('detects target words in kana or kanji', () => {
    expect(itemsUsed('ゲームが好きです', ['v:suki'])).toEqual(['v:suki']);
    expect(itemsUsed('げーむがすきです', ['v:suki'])).toEqual(['v:suki']);
    expect(itemsUsed('こんにちは', ['v:suki'])).toEqual([]);
  });
});

describe('LearnPage', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
  });

  it('plans a first lesson for a new learner and shows the first milestone', async () => {
    renderPage();
    expect(await screen.findByText("Today's lesson")).toBeInTheDocument();
    const first = content.milestonesInOrder[0]!;
    expect(screen.getByText(first.title)).toBeInTheDocument();
    expect(screen.getByText("You'll meet")).toBeInTheDocument();
  });

  it('starting a lesson records it and creates an active goal and introduced vocabulary', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Start lesson' }));
    // jsdom has no speech synthesis, so the scene (an example sentence) starts with the text.
    expect(await screen.findByRole('heading', { name: "Today's scene" })).toBeInTheDocument();
    await waitFor(async () => {
      expect(await db.lessons.count()).toBe(1);
      expect(await db.learning_goals.count()).toBe(1);
      expect(await db.user_vocabulary.count()).toBeGreaterThan(0);
    });
    const vocab = await db.user_vocabulary.toArray();
    expect(vocab.every((v) => v.status === 'introduced')).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Break it down' }));
    expect(await screen.findByRole('heading', { name: 'Breaking it down' })).toBeInTheDocument();
    expect(screen.getByText('New today')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('button', { name: /Got it|Show answer|Check|I remember/ }).catch(() => screen.findByText(/Practice/))).toBeTruthy();
  });

  it('opens with a real clip when imported media contains a new word', async () => {
    const { putRow } = await import('../../services/db');
    await putRow('media', {
      id: 'm1', title: 'Polar Bear Cafe', media_type: 'anime', part_label: 'Ep 1', series_id: null, artwork_url: null,
      local_key: 'local:abc', transcript_format: 'whisper', status: 'in_progress', stats: null,
    });
    await putRow('media_segments', {
      id: 's1', media_id: 'm1', idx: 0, start_ms: 5000, end_ms: 8000, text: 'はじめまして。', speaker: null,
      tokens: [{ surface: 'はじめまして', vocabId: 'v:hajimemashite' }, { surface: '。' }],
    });
    const user = userEvent.setup();
    renderPage();
    expect(await screen.findByText(/Built around a real scene from/)).toBeInTheDocument();
    expect(screen.getByText('Polar Bear Cafe · Ep 1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Start lesson' }));
    // No video or audio on this device (no media server in tests): the scene starts as text and says why.
    expect(await screen.findByText(/no video or audio for this episode/)).toBeInTheDocument();
    expect(screen.getByText('Machine transcript')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'はじめまして' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Break it down' }));
    expect(await screen.findByText('New')).toBeInTheDocument();
  });

  it('finishing early completes the lesson without inventing results', async () => {
    const user = userEvent.setup();
    renderPage('/learn?mode=low_energy');
    await user.click(await screen.findByRole('button', { name: 'Start lesson' }));
    await user.click(await screen.findByRole('button', { name: 'Finish early' }));
    expect(await screen.findByText('Lesson done')).toBeInTheDocument();
    expect(screen.getByText(/0 answers practised/)).toBeInTheDocument();
    await waitFor(async () => {
      const lessons = await db.lessons.toArray();
      expect(lessons.map((l) => `${l.mode}:${l.completed_at ? 'done' : 'open'}`)).toEqual(['low_energy:done']);
    }, { timeout: 4000 });
  });
});

describe('itemsUsed grammar', () => {
  it('recognises a pattern like N1 は N2 です in a learner sentence', () => {
    expect(itemsUsed('わたしはがくせいです。', ['g:x-wa-y-desu'])).toEqual(['g:x-wa-y-desu']);
  });
});
