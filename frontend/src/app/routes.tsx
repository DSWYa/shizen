import type { RouteObject } from 'react-router';
import { AppLayout } from './AppLayout';

// Lead-owned. Each feature folder exports a `Page` component from its index.ts.
const lazyPage = (load: () => Promise<{ Page: React.ComponentType }>) => async () => ({ Component: (await load()).Page });

export const routes: RouteObject[] = [
  {
    path: '/',
    Component: AppLayout,
    children: [
      { index: true, lazy: lazyPage(() => import('../features/home')) },
      { path: 'learn/*', lazy: lazyPage(() => import('../features/learn')) },
      { path: 'review/*', lazy: lazyPage(() => import('../features/review')) },
      { path: 'media/*', lazy: lazyPage(() => import('../features/media')) },
      { path: 'vocabulary/*', lazy: lazyPage(() => import('../features/vocabulary')) },
      { path: 'progress/*', lazy: lazyPage(() => import('../features/progress')) },
      { path: 'settings/*', lazy: lazyPage(() => import('../features/settings')) },
      { path: 'auth/*', lazy: lazyPage(() => import('../features/auth')) },
    ],
  },
];
