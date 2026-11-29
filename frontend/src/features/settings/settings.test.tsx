import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readPreferences } from '../../hooks/use-preferences';
import { db } from '../../services/db';
import { Page } from './index';

beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())); });
afterEach(cleanup);

describe('Settings', () => {
  it('creates exactly one default preferences row', async () => {
    render(<Page />);
    expect(await screen.findByRole('radio', { name: /Normal/ })).toBeChecked();
    expect(await db.user_preferences.count()).toBe(1);
    expect(await readPreferences()).toMatchObject({ daily_mode: 'normal', show_romaji: false, desired_retention: 0.9, interests: [] });
  });

  it('saves changes to the preferences row', async () => {
    render(<Page />);
    fireEvent.click(await screen.findByRole('radio', { name: /Deep dive/ }));
    await waitFor(async () => expect((await readPreferences())?.daily_mode).toBe('deep_dive'));

    fireEvent.click(screen.getByRole('switch', { name: 'Show romaji' }));
    await waitFor(async () => expect((await readPreferences())?.show_romaji).toBe(true));

    fireEvent.click(screen.getByRole('button', { name: /Anime/ }));
    await waitFor(async () => expect((await readPreferences())?.interests).toEqual(['anime']));
    expect(screen.getByRole('button', { name: /Anime/ })).toHaveAttribute('aria-pressed', 'true');
    expect(await db.user_preferences.count()).toBe(1);
  });

  it('has no dead export buttons', async () => {
    render(<Page />);
    await screen.findByText('Your data');
    expect(screen.queryByRole('button', { name: /export|backup/i })).toBeNull();
  });
});
