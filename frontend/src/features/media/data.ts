import { useLiveQuery } from 'dexie-react-hooks';
import type { MediaRow, MediaSegmentRow } from '@shizen/engine';
import { db, getCurrentUserId } from '../../services/db';

const mine = <T extends { user_id: string; deleted_at: string | null }>(r: T) => r.user_id === getCurrentUserId() && !r.deleted_at;

/** All media for the current user, newest first. `undefined` while loading. */
export function useMediaList(): MediaRow[] | undefined {
  return useLiveQuery(async () => {
    const rows = (await db.media.toArray()).filter(mine);
    return rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, []);
}

/** `undefined` while loading, `null` when not found. */
export function useMedia(id: string): MediaRow | null | undefined {
  return useLiveQuery(async () => {
    const row = await db.media.get(id);
    return row && mine(row) ? row : null;
  }, [id]);
}

export function useSegments(mediaId: string): MediaSegmentRow[] | undefined {
  return useLiveQuery(async () => {
    const rows = await db.media_segments.where('[media_id+idx]').between([mediaId, -Infinity], [mediaId, Infinity]).toArray();
    return rows.filter(mine);
  }, [mediaId]);
}
