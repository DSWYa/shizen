import { describe, expect, it } from 'vitest';
import { routes } from './routes';

describe('routes', () => {
  it('registers every main navigation section', () => {
    const paths = routes[0]!.children!.map((r) => r.path ?? '/');
    for (const p of ['learn/*', 'review/*', 'media/*', 'vocabulary/*', 'progress/*', 'settings/*']) expect(paths).toContain(p);
  });
});
