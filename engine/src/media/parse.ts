import { prepareInput } from './normalize';
import { parseAss } from './parse-ass';
import { parseSrt } from './parse-srt';
import { parseText } from './parse-text';
import { parseVtt } from './parse-vtt';
import type { ParseResult, SubtitleFormat } from './types';

/** Guess the subtitle format from the file name, falling back to content sniffing. */
export function detectFormat(text: string, filename = ''): SubtitleFormat {
  const ext = /\.([a-z0-9]+)$/i.exec(filename)?.[1]?.toLowerCase();
  if (ext === 'srt') return 'srt';
  if (ext === 'vtt') return 'vtt';
  if (ext === 'ass' || ext === 'ssa') return 'ass';
  const body = prepareInput(text);
  if (/^\s*WEBVTT/.test(body)) return 'vtt';
  if (/^\s*\[Script Info\]/im.test(body) || /^Dialogue\s*:/im.test(body)) return 'ass';
  if (/\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}\s*-->/.test(body)) return 'srt';
  if (/\d{1,2}:\d{2}[.]\d{3}\s+-->/.test(body)) return 'vtt';
  return 'txt';
}

/** Parse any supported subtitle / transcript text. */
export function parseSubtitles(text: string, filename = ''): ParseResult {
  const format = detectFormat(text, filename);
  switch (format) {
    case 'srt': return parseSrt(text);
    case 'vtt': return parseVtt(text);
    case 'ass': return parseAss(text);
    case 'txt': return parseText(text);
  }
}
