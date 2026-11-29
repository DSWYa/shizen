import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Vitest runs without globals, so Testing Library can't auto-unmount; do it here so
// components from one test (and their async DB work) never leak into the next.
afterEach(cleanup);
