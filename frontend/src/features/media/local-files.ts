/**
 * Local video/audio files. They never leave the device and are never synced.
 *
 * - Everywhere: a picked File becomes an object URL for this session only.
 * - Chromium (File System Access API): the FileSystemFileHandle is kept in a
 *   separate, device-only IndexedDB database so the file can be reopened
 *   after a reload with one click (the browser asks for permission again).
 *
 * MediaRow.local_key is only an opaque key ("local:<uuid>"), never a path.
 */
import Dexie, { type EntityTable } from 'dexie';

interface PermissionCapableHandle extends FileSystemFileHandle {
  queryPermission?: (d: { mode: 'read' }) => Promise<PermissionState>;
  requestPermission?: (d: { mode: 'read' }) => Promise<PermissionState>;
}

interface LocalFileRecord {
  key: string;
  name: string;
  size: number;
  type: string;
  handle?: FileSystemFileHandle;
}

class LocalFilesDB extends Dexie {
  files!: EntityTable<LocalFileRecord, 'key'>;
  constructor() {
    super('shizen-media-local');
    this.version(1).stores({ files: 'key' });
  }
}

const localDb = new LocalFilesDB();
const sessionUrls = new Map<string, string>();

type PickerWindow = Window & {
  showOpenFilePicker?: (o: unknown) => Promise<FileSystemFileHandle[]>;
};

export const MEDIA_ACCEPT = 'video/*,audio/*,.mkv';

export function supportsFileHandles(): boolean {
  return typeof window !== 'undefined' && typeof (window as PickerWindow).showOpenFilePicker === 'function';
}

export function newLocalKey(): string {
  return `local:${crypto.randomUUID()}`;
}

/** Chromium-only picker that also returns a handle. Returns null if cancelled. */
export async function pickMediaWithHandle(): Promise<{ file: File; handle: FileSystemFileHandle } | null> {
  const picker = (window as PickerWindow).showOpenFilePicker;
  if (!picker) return null;
  try {
    const [handle] = await picker({
      multiple: false,
      types: [{ description: 'Video or audio', accept: { 'video/*': ['.mp4', '.mkv', '.webm', '.mov', '.m4v'], 'audio/*': ['.mp3', '.m4a', '.aac', '.ogg', '.opus', '.wav', '.flac'] } }],
    });
    if (!handle) return null;
    return { file: await handle.getFile(), handle };
  } catch {
    return null; // user cancelled
  }
}

/** Attach a file to a media key for this session (and remember the handle where supported). */
export async function attachFile(key: string, file: File, handle?: FileSystemFileHandle): Promise<string> {
  const old = sessionUrls.get(key);
  if (old) URL.revokeObjectURL(old);
  const url = URL.createObjectURL(file);
  sessionUrls.set(key, url);
  try {
    await localDb.files.put({ key, name: file.name, size: file.size, type: file.type, handle });
  } catch {
    // Some browsers can't store handles; the session URL still works.
    await localDb.files.put({ key, name: file.name, size: file.size, type: file.type }).catch(() => undefined);
  }
  return url;
}

export function getSessionUrl(key: string): string | null {
  return sessionUrls.get(key) ?? null;
}

export async function getLocalRecord(key: string): Promise<LocalFileRecord | null> {
  try { return (await localDb.files.get(key)) ?? null; } catch { return null; }
}

/**
 * Reopen a remembered file from its handle. Must be called from a click
 * (the permission prompt needs a user gesture).
 */
export async function reopenFromHandle(key: string): Promise<string | 'denied' | 'missing'> {
  const rec = await getLocalRecord(key);
  const handle = rec?.handle as PermissionCapableHandle | undefined;
  if (!handle) return 'missing';
  try {
    let state = (await handle.queryPermission?.({ mode: 'read' })) ?? 'granted';
    if (state !== 'granted') state = (await handle.requestPermission?.({ mode: 'read' })) ?? 'denied';
    if (state !== 'granted') return 'denied';
    const file = await handle.getFile();
    return await attachFile(key, file, handle);
  } catch {
    return 'missing'; // file moved or deleted
  }
}

export async function forgetLocalFile(key: string): Promise<void> {
  const url = sessionUrls.get(key);
  if (url) URL.revokeObjectURL(url);
  sessionUrls.delete(key);
  await localDb.files.delete(key).catch(() => undefined);
}
