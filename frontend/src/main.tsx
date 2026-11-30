import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './styles/index.css';
import { initAuth } from './services/auth';
import { installScheduleRecompute } from './services/schedule-recompute';
import { getServerConfig, pairFromLocation } from './services/media-server';

installScheduleRecompute();
initAuth();
// A pairing link from `shizen-media serve` (#media-server=…&token=…) connects this browser to the learner's PC.
const paired = pairFromLocation();
// Re-link imported episodes when the curriculum has grown (lazy, off the critical path).
setTimeout(() => {
  void import('./features/media/relink').then((m) => m.relinkStoredMedia()).catch(() => undefined);
}, 2000);
// Opening a pairing link in a tab that already has SHIZEN open only changes the #fragment.
window.addEventListener('hashchange', () => {
  if (pairFromLocation()) void import('./features/media/server-sync').then((m) => m.syncFromServer()).catch(() => undefined);
});
// New episodes on the learner's media server are imported on their own.
if (getServerConfig()) {
  setTimeout(() => {
    void import('./features/media/server-sync').then((m) => m.syncFromServer()).catch(() => undefined);
  }, paired ? 500 : 4000);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
