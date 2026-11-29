import { prepareInput } from './normalize';
import { finalizeCues, type RawCue } from './segments';
import type { ParseResult } from './types';

/**
 * Split one line into sentences after 。！？!? (and ‼ ⁉), keeping trailing
 * closing quotes/brackets with their sentence. Quote nesting is not tracked,
 * so 「行こう！」と言った。 becomes 「行こう！」 + と言った。 (simple splitter).
 */
export function splitSentences(line: string): string[] {
  const out: string[] = [];
  const re = /[^。！？!?‼⁉]*(?:[。！？!?‼⁉]+[」』）)】〕"'’”]*|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line)) && m[0] !== '') {
    const s = m[0].trim();
    if (s) out.push(s);
  }
  return out;
}

/** Plain-text transcript: one segment per sentence (split on 。！？ and line breaks). No timings. */
export function parseText(input: string): ParseResult {
  const cues: RawCue[] = [];
  for (const line of prepareInput(input).split('\n')) {
    for (const sentence of splitSentences(line)) cues.push({ start_ms: null, end_ms: null, text: sentence });
  }
  return { segments: finalizeCues(cues), format: 'txt', warnings: [] };
}
