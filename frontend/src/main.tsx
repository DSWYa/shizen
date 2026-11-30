import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './styles/index.css';
import { initAuth } from './services/auth';
import { installScheduleRecompute } from './services/schedule-recompute';

installScheduleRecompute();
initAuth();
// Re-link imported episodes when the curriculum has grown (lazy, off the critical path).
setTimeout(() => {
  void import('./features/media/relink').then((m) => m.relinkStoredMedia()).catch(() => undefined);
}, 2000);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
