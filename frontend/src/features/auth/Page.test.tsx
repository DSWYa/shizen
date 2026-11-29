import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Page } from './index';

describe('auth page without Supabase configuration', () => {
  it('explains local-only mode and still offers backups', () => {
    render(<Page />);
    expect(screen.getByText("Sync isn't set up")).toBeInTheDocument();
    expect(screen.queryByText('Sign in to sync')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download backup' })).toBeInTheDocument();
  });
});
