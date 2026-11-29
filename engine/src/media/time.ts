/**
 * Parse a subtitle timestamp into milliseconds.
 * Accepts SRT (00:01:02,345), VTT (01:02.345 or 00:01:02.345) and ASS (0:01:02.34).
 * Returns null when the string is not a timestamp.
 */
export function parseTimestamp(input: string): number | null {
  const m = /^\s*(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?\s*$/.exec(input);
  if (!m) return null;
  const h = m[1] ? Number(m[1]) : 0;
  const min = Number(m[2]);
  const s = Number(m[3]);
  if (min > 59 || s > 59) return null;
  const frac = m[4] ?? '0';
  // "34" in ASS is centiseconds; "345" is milliseconds; "3" is tenths.
  const ms = Number(frac.padEnd(3, '0'));
  return ((h * 60 + min) * 60 + s) * 1000 + ms;
}

/** Format milliseconds as h:mm:ss (for display), dropping hours when zero. */
export function formatTimestamp(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0');
  return `${h ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}
