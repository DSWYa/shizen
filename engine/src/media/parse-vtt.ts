import { prepareInput, stripMarkupTags } from './normalize';
import { finalizeCues, type RawCue } from './segments';
import { parseTimestamp } from './time';
import type { ParseResult } from './types';

const TIMING = /^\s*(\S+)\s+-->\s+(\S+)(.*)$/;

/**
 * Parse WebVTT. Skips the header, NOTE/STYLE/REGION blocks and cue identifiers,
 * ignores cue settings (line:0 position:50% …), reads <v Speaker> voice tags.
 */
export function parseVtt(input: string): ParseResult {
  const blocks = prepareInput(input).split(/\n[ \t]*\n/);
  const cues: RawCue[] = [];
  const warnings: string[] = [];
  blocks.forEach((block, bi) => {
    const lines = block.split('\n').filter((l, li) => li > 0 || l.trim() !== '');
    if (lines.length === 0) return;
    const first = lines[0]!.trim();
    if (bi === 0 && first.startsWith('WEBVTT')) {
      // Header block may be immediately followed by a cue in malformed files; fall through only if it contains timing.
      if (!lines.some((l) => TIMING.test(l))) return;
    }
    if (/^(NOTE|STYLE|REGION)(\s|$)/.test(first)) return;
    const ti = lines.findIndex((l) => TIMING.test(l));
    if (ti < 0) return;
    const timing = TIMING.exec(lines[ti]!)!;
    const start = parseTimestamp(timing[1]!);
    const end = parseTimestamp(timing[2]!);
    if (start === null || end === null) {
      warnings.push(`Skipped cue with unreadable timing: "${lines[ti]!.trim()}"`);
      return;
    }
    const body = lines.slice(ti + 1).join('\n');
    const voice = /<v(?:\.[^\s>]*)?\s+([^>]+)>/.exec(body);
    cues.push({ start_ms: start, end_ms: end, text: stripMarkupTags(body), speaker: voice ? voice[1]!.trim() : null });
  });
  return { segments: finalizeCues(cues), format: 'vtt', warnings };
}
