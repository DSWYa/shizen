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
    // jsdom has no speech synthesis, so the encounter starts with the text.
    expect(await screen.findByText(/Audio isn't available/)).toBeInTheDocument();
    await waitFor(async () => {
      expect(await db.lessons.count()).toBe(1);
      expect(await db.learning_goals.count()).toBe(1);
      expect(await db.user_vocabulary.count()).toBeGreaterThan(0);
    });
    const vocab = await db.user_vocabulary.toArray();
    expect(vocab.every((v) => v.status === 'introduced')).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('button', { name: 'Got it' })).toBeInTheDocument();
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
