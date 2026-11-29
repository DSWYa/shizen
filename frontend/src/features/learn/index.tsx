import { Route, Routes } from 'react-router';
import { KanaPage } from './kana/KanaPage';
import { LearnPage } from './LearnPage';

export function Page() {
  return (
    <Routes>
      <Route index element={<LearnPage />} />
      <Route path="kana" element={<KanaPage />} />
    </Routes>
  );
}
