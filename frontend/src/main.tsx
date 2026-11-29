import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './styles/index.css';
import { initAuth } from './services/auth';
import { installScheduleRecompute } from './services/schedule-recompute';

installScheduleRecompute();
initAuth();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
