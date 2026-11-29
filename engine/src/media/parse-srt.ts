import { prepareInput, stripBraceOverrides, stripMarkupTags } from './normalize';
import { finalizeCues, type RawCue } from './segments';
import { parseTimestamp } from './time';
import type { ParseResult } from './types';

const TIMING = /^\s*(\S+)\s*-->\s*(\S+)/;

/** Parse SubRip (.srt). Tolerates missing index lines, '.' decimal separators and stray blank lines. */
export function parseSrt(input: string): ParseResult {
  const lines = prepareInput(input).split('\n');
  const cues: RawCue[] = [];
  const warnings: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    const timing = TIMING.exec(line);
    if (!timing) { i++; continue; }
    const start = parseTimestamp(timing[1]!);
    const end = parseTimestamp(timing[2]!);
    i++;
    const text: string[] = [];
    while (i < lines.length && lines[i]!.trim() !== '') {
      // A following cue without a blank separator: index line + timing line.
      if (TIMING.test(lines[i]!) || (/^\d+$/.test(lines[i]!.trim()) && TIMING.test(lines[i + 1] ?? ''))) break;
      text.push(lines[i]!);
      i++;
    }
    if (start === null || end === null) {
      warnings.push(`Skipped cue with unreadable timing: "${line.trim()}"`);
      continue;
    }
    cues.push({ start_ms: start, end_ms: end, text: stripMarkupTags(stripBraceOverrides(text.join('\n'))) });
  }
  return { segments: finalizeCues(cues), format: 'srt', warnings };
}
