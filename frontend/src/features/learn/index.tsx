import { Route, Routes } from 'react-router';
import { KanaPage } from './kana/KanaPage';
import { LearnPage } from './LearnPage';
import { TalkPage } from './talk/TalkPage';

export function Page() {
  return (
    <Routes>
      <Route index element={<LearnPage />} />
      <Route path="kana" element={<KanaPage />} />
      <Route path="talk" element={<TalkPage />} />
      <Route path="talk/:scenarioId" element={<TalkPage />} />
    </Routes>
  );
}
