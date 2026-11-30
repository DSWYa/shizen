/**
 * Lesson audio: a small Japanese-track audio file per imported episode, kept in
 * a device-only IndexedDB database (never synced; the files are the learner's
 * own media). With it, Listen can play the real line a word was said in
 * without reopening the video.
 */
import Dexie, { type EntityTable } from 'dexie';

interface LessonAudioRecord {
  mediaId: string;
  name: string;
  size: number;
  blob: Blob;
  addedAt: string;
}

class LessonAudioDB extends Dexie {
  audio!: EntityTable<LessonAudioRecord, 'mediaId'>;
  constructor() {
    super('shizen-lesson-audio');
    this.version(1).stores({ audio: 'mediaId' });
  }
}

const audioDb = new LessonAudioDB();
const urls = new Map<string, string>();
const listeners = new Set<() => void>();
let version = 0;

function changed() {
  version++;
  for (const l of listeners) l();
}

export function subscribeLessonAudio(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function lessonAudioVersion(): number {
  return version;
}

export async function saveLessonAudio(mediaId: string, file: File): Promise<void> {
  await audioDb.audio.put({ mediaId, name: file.name, size: file.size, blob: file, addedAt: new Date().toISOString() });
  const old = urls.get(mediaId);
  if (old) URL.revokeObjectURL(old);
  urls.delete(mediaId);
  // Ask the browser not to evict it under storage pressure (best effort).
  void navigator.storage?.persist?.().catch(() => undefined);
  changed();
}

export async function removeLessonAudio(mediaId: string): Promise<void> {
  await audioDb.audio.delete(mediaId);
  const old = urls.get(mediaId);
  if (old) URL.revokeObjectURL(old);
  urls.delete(mediaId);
  changed();
}

export async function lessonAudioInfo(mediaId: string): Promise<{ name: string; size: number } | null> {
  const r = await audioDb.audio.get(mediaId);
  return r ? { name: r.name, size: r.size } : null;
}

export async function mediaWithLessonAudio(): Promise<Set<string>> {
  return new Set((await audioDb.audio.toCollection().primaryKeys()) as string[]);
}

async function urlFor(mediaId: string): Promise<string | null> {
  const cached = urls.get(mediaId);
  if (cached) return cached;
  const r = await audioDb.audio.get(mediaId);
  if (!r) return null;
  const url = URL.createObjectURL(r.blob);
  urls.set(mediaId, url);
  return url;
}

let player: HTMLAudioElement | null = null;
let stopTimer: ReturnType<typeof setInterval> | null = null;

/** Play [start, end] of an episode's lesson audio, with a little air on both sides. */
export async function playLine(mediaId: string, startMs: number, endMs: number): Promise<boolean> {
  const url = await urlFor(mediaId);
  if (!url) return false;
  player ??= new Audio();
  const a = player;
  if (stopTimer) clearInterval(stopTimer);
  a.pause();
  if (a.src !== url) {
    a.src = url;
    await new Promise<void>((resolve) => {
      if (a.readyState >= 1) return resolve();
      a.addEventListener('loadedmetadata', () => resolve(), { once: true });
      a.addEventListener('error', () => resolve(), { once: true });
    });
  }
  a.currentTime = Math.max(0, startMs / 1000 - 0.2);
  const stopAt = endMs / 1000 + 0.3;
  try {
    await a.play();
  } catch {
    return false;
  }
  stopTimer = setInterval(() => {
    if (a.currentTime >= stopAt || a.paused) {
      a.pause();
      if (stopTimer) clearInterval(stopTimer);
      stopTimer = null;
    }
  }, 40);
  return true;
}
