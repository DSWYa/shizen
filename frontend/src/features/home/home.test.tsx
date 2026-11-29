import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db, putRow } from '../../services/db';
import { Page } from './index';

const renderHome = () => render(<MemoryRouter><Page /></MemoryRouter>);

beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())); });
afterEach(cleanup);

describe('Home with an empty database (first run)', () => {
  it('invites the first lesson and offers all three modes', async () => {
    renderHome();
    expect(await screen.findByRole('heading', { level: 1, name: 'Start your first lesson' })).toBeInTheDocument();
    const modes = within(screen.getByRole('region', { name: 'Start your first lesson' })).getAllByRole('link');
    expect(modes.map((a) => a.getAttribute('href'))).toEqual(['/learn?mode=low_energy', '/learn?mode=normal', '/learn?mode=deep_dive']);
  });

  it('shows honest empty states instead of numbers', async () => {
    renderHome();
    expect(await screen.findByText('Nothing to review yet')).toBeInTheDocument();
    expect(await screen.findByText('No goals yet')).toBeInTheDocument();
    expect(await screen.findByText('No words yet')).toBeInTheDocument();
    expect(await screen.findByText('Your skills will show here')).toBeInTheDocument();
    expect(await screen.findByText('Add something you enjoy')).toBeInTheDocument();
    expect(await screen.findByText(/There is no streak to protect/)).toBeInTheDocument();
    // No review count, no "Start review" button when there is nothing to review.
    expect(screen.queryByRole('link', { name: 'Start review' })).toBeNull();
    expect(screen.queryByText(/items? (is|are) due/)).toBeNull();
  });

  it('does not write anything to the database just by being viewed', async () => {
    renderHome();
    await screen.findByText('Nothing to review yet');
    expect(await db.outbox.count()).toBe(0);
    expect(await db.user_preferences.count()).toBe(0);
  });
});

describe('Home with data', () => {
  it('counts only due, live, unsuspended review items', async () => {
    const past = new Date(Date.now() - 3_600_000).toISOString();
    const future = new Date(Date.now() + 86_400_000).toISOString();
    const memory = (due: string, state: 'review' | 'new' = 'review') => ({ due, stability: 3, difficulty: 5, elapsed_days: 1, scheduled_days: 1, reps: state === 'new' ? 0 : 2, lapses: 0, state, last_review: null });
    const base = { successful_recalls: 0, suspended: false };
    await putRow('review_schedule', { id: 'a', item_id: 'v:a', skill: 'reading', memory: memory(past), ...base });
    await putRow('review_schedule', { id: 'b', item_id: 'v:b', skill: 'listening', memory: memory(past), ...base });
    await putRow('review_schedule', { id: 'c', item_id: 'v:c', skill: 'reading', memory: memory(future), ...base });
    await putRow('review_schedule', { id: 'd', item_id: 'v:d', skill: 'reading', memory: memory(past), ...base, suspended: true });
    await putRow('review_schedule', { id: 'e', item_id: 'v:e', skill: 'reading', memory: memory(past, 'new'), ...base });

    renderHome();
    expect(await screen.findByText('items are due')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start review' })).toHaveAttribute('href', '/review');
  });

  it('marks the preferred daily mode', async () => {
    await putRow('user_preferences', { id: 'p', daily_mode: 'deep_dive', interests: [], immersion_level: 0, show_romaji: false, priority_weights: null, script_thresholds: null, desired_retention: 0.9 });
    renderHome();
    const tile = (await screen.findByText('Your usual')).closest('a')!;
    expect(tile).toHaveAttribute('href', '/learn?mode=deep_dive');
  });
});
