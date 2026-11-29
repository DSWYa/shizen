import { prepareInput } from './normalize';
import { finalizeCues, type RawCue } from './segments';
import { parseTimestamp } from './time';
import type { ParseResult } from './types';

const DEFAULT_FORMAT = ['layer', 'start', 'end', 'style', 'name', 'marginl', 'marginr', 'marginv', 'effect', 'text'];

/**
 * Convert ASS dialogue text to plain text: drop {override} blocks (including
 * vector drawings started by {\p1} until {\p0}), \N and \n → newline, \h → space.
 */
export function stripAssText(text: string): string {
  let out = '';
  let drawing = false;
  const re = /\{([^}]*)\}/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (!drawing) out += text.slice(last, m.index);
    const p = /\\p(\d+)/.exec(m[1]!);
    if (p) drawing = p[1] !== '0';
    last = m.index + m[0].length;
  }
  if (!drawing) out += text.slice(last);
  return out.replace(/\\[Nn]/g, '\n').replace(/\\h/g, ' ');
}

/** Parse Advanced SubStation Alpha / SSA (.ass, .ssa). Only `Dialogue:` lines in [Events] are used. */
export function parseAss(input: string): ParseResult {
  const lines = prepareInput(input).split('\n');
  const cues: RawCue[] = [];
  const warnings: string[] = [];
  let section = '';
  let format = DEFAULT_FORMAT;
  for (const line of lines) {
    const trimmed = line.trim();
    const sec = /^\[(.+)\]$/.exec(trimmed);
    if (sec) { section = sec[1]!.toLowerCase(); continue; }
    if (section !== 'events') continue;
    if (/^format\s*:/i.test(trimmed)) {
      format = trimmed.replace(/^format\s*:/i, '').split(',').map((f) => f.trim().toLowerCase());
      continue;
    }
    if (!/^dialogue\s*:/i.test(trimmed)) continue; // Comment:, Picture:, Sound: …
    const body = trimmed.replace(/^dialogue\s*:\s*/i, '');
    // Text is the last field and may itself contain commas.
    const parts = body.split(',');
    const fields = parts.slice(0, format.length - 1);
    fields.push(parts.slice(format.length - 1).join(','));
    const get = (name: string) => fields[format.indexOf(name)] ?? '';
    const start = parseTimestamp(get('start'));
    const end = parseTimestamp(get('end'));
    if (start === null || end === null) {
      warnings.push(`Skipped Dialogue line with unreadable timing: "${trimmed.slice(0, 60)}"`);
      continue;
    }
    cues.push({ start_ms: start, end_ms: end, text: stripAssText(get('text')), speaker: get('name').trim() || null });
  }
  return { segments: finalizeCues(cues), format: 'ass', warnings };
}
