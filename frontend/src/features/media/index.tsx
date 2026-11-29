import { Route, Routes } from 'react-router';
import { AddMediaPage } from './AddMediaPage';
import { LibraryPage } from './LibraryPage';
import { MediaDetailPage } from './MediaDetailPage';

/** Media feature. Mounted by the app at `media/*`. */
export function Page() {
  return (
    <Routes>
      <Route index element={<LibraryPage />} />
      <Route path="add" element={<AddMediaPage />} />
      <Route path=":id" element={<MediaDetailPage />} />
    </Routes>
  );
}
