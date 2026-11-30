import { describe, expect, it } from 'vitest';
import { duplicatesToRemove, matchByFingerprint } from './server-sync';

describe('matchByFingerprint', () => {
  const fp = [92030, 99910, 110880, 113000, 120000, 125500, 130000, 133333];
  it('finds the hand-imported copy even with a dropped line', () => {
    const candidates = [
      { id: 'other', starts: new Set([1, 2, 3]) },
      { id: 'pbc', starts: new Set(fp.slice(1)) },
    ];
    expect(matchByFingerprint({ fingerprint: fp }, candidates)).toBe('pbc');
  });
  it('needs most lines to agree', () => {
    expect(matchByFingerprint({ fingerprint: fp }, [{ id: 'x', starts: new Set(fp.slice(0, 4)) }])).toBeNull();
    expect(matchByFingerprint({ fingerprint: [1, 2] }, [{ id: 'x', starts: new Set([1, 2]) }])).toBeNull();
  });
});

describe('duplicatesToRemove', () => {
  it('keeps the oldest copy of each server episode', () => {
    const rows = [
      { id: 'b', local_key: 'server:e1', created_at: '2026-11-30T10:00:00Z' },
      { id: 'a', local_key: 'server:e1', created_at: '2026-11-30T09:00:00Z' },
      { id: 'c', local_key: 'server:e2', created_at: '2026-11-30T09:00:00Z' },
      { id: 'd', local_key: 'local:x', created_at: '2026-11-30T09:00:00Z' },
      { id: 'e', local_key: 'local:x', created_at: '2026-11-30T09:00:00Z' },
    ];
    expect(duplicatesToRemove(rows)).toEqual(['b']);
  });
});
