import { describe, expect, it } from 'vitest';
import { SKILLS, SYNC_TABLES } from './types';

describe('contracts', () => {
  it('tracks production separately from recognition', () => {
    expect(SKILLS).toContain('written_production');
    expect(SKILLS).toContain('reading');
  });
  it('lists synced tables', () => expect(SYNC_TABLES.length).toBeGreaterThan(5));
});
