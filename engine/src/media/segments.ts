import { cleanCueText } from './normalize';
import type { ParsedSegment } from './types';

export interface RawCue {
  start_ms: number | null;
  end_ms: number | null;
  /** Text with format-specific markup already removed; lines joined by \n. */
  text: string;
  speaker?: string | null;
}

/**
 * Clean raw cues, drop empty ones, order by start time (stable, so overlapping
 * cues keep file order) and assign sequential idx values.
 */
export function finalizeCues(cues: RawCue[]): ParsedSegment[] {
  const cleaned = cues
    .map((c, order) => ({ c, order, clean: cleanCueText(c.text, c.speaker ?? null) }))
    .filter((x) => x.clean.text.length > 0);
  cleaned.sort((a, b) => {
    const sa = a.c.start_ms ?? Number.POSITIVE_INFINITY;
    const sb = b.c.start_ms ?? Number.POSITIVE_INFINITY;
    return sa === sb ? a.order - b.order : sa - sb;
  });
  return cleaned.map((x, idx) => ({
    idx,
    start_ms: x.c.start_ms,
    end_ms: x.c.end_ms,
    text: x.clean.text,
    speaker: x.clean.speaker,
    nonDialogue: x.clean.nonDialogue,
  }));
}
