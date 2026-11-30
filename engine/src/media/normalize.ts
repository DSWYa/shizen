/**
 * Text normalisation shared by all subtitle parsers.
 *
 * Display text keeps sound-effect brackets (［拍手］) so the transcript stays an
 * honest copy of the subtitle file; `dialogueText()` removes them for linking,
 * coverage and clip selection.
 */

/** Strip a UTF-8 BOM and normalise CRLF / CR line endings to LF. */
export function prepareInput(text: string): string {
  return text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
}

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', lrm: '', rlm: '',
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, body: string) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[body.toLowerCase()] ?? m;
  });
}

/** Remove HTML-ish markup used by SRT/VTT (<i>, <font>, <c.x>, <v>, <ruby>/<rt>, timestamps). */
export function stripMarkupTags(text: string): string {
  return text
    .replace(/<rt[^>]*>[\s\S]*?<\/rt>/gi, '') // ruby readings: keep the base text only
    .replace(/<rp[^>]*>[\s\S]*?<\/rp>/gi, '')
    .replace(/<[^>\n]*>/g, '');
}

/** Remove ASS-style override blocks ({\an8}{\i1}) that sometimes appear in SRT files too. */
export function stripBraceOverrides(text: string): string {
  return text.replace(/\{\\[^}]*\}/g, '');
}

const KANJI = '\\u3400-\\u4DBF\\u4E00-\\u9FFF\\uF900-\\uFAFF々〆ヶ';
const KANA = 'ぁ-ゖァ-ヺー';
const AOZORA_RUBY = new RegExp(`[｜|]?([${KANJI}]+)《[^》]*》`, 'g');
const AOZORA_RUBY_MARKED = /[｜|]([^｜|《》\n]+)《[^》]*》/g;
const PAREN_RUBY = new RegExp(`([${KANJI}]+)[（(]([${KANA}]+)[）)]`, 'g');

/**
 * Remove inline ruby annotations, keeping the base text:
 *   ｜東京《とうきょう》 → 東京, 漢字《かんじ》 → 漢字, 食(た)べる → 食べる.
 */
export function stripRuby(text: string): string {
  return text.replace(AOZORA_RUBY_MARKED, '$1').replace(AOZORA_RUBY, '$1').replace(PAREN_RUBY, '$1');
}

/** Words that, when bracketed at the start of a line, are sound cues rather than speaker names. */
const SFX_WORDS = /^(笑|笑い|笑い声|拍手|歓声|ため息|溜息|息|泣き声|泣|咳|咳払い|足音|物音|音|ドア|チャイム|電話|着信音|悲鳴|叫び|うめき|BGM|音楽|SE|雨音|風)/;

const WHOLE_PAREN_LINE = /^[（(][^（）()]*[）)]$/;
const LEADING_PAREN_SPEAKER = /^[（(]([^（）()\s]{1,12})[）)]\s*(\S[\s\S]*)$/;
const LEADING_COLON_SPEAKER = /^([^\s：:「」（）()［］[\]]{1,10})[：:](?!\/)\s*(\S[\s\S]*)$/;
const DIALOGUE_DASH = /^[-－―‐]\s*/;
/** Fan-sub kaomoji: a bracketed group with no kana, kanji or latin letters, plus its "arms". */
const KAOMOJI = /[～~]?[oOヽ٩]?[（(][^ぁ-ゖァ-ヺ一-鿿A-Za-z\n]{1,14}[）)][～~]?[ツノﾉ/oO]?|[（(][～~]?[oO]?[￣▽≧≦^ω・´｀＾*＊\s]{2,12}[）)][～~]?[oO]?/g;

export interface CleanedCue {
  text: string;
  speaker: string | null;
  nonDialogue: boolean;
}

/**
 * Clean a raw cue (already stripped of format-specific markup):
 * trims, removes dialogue dashes, extracts a speaker label like （太郎） or 太郎：,
 * strips ruby and flags non-dialogue lines.
 */
export function cleanCueText(raw: string, speakerHint: string | null = null): CleanedCue {
  let speaker: string | null = speakerHint && speakerHint.trim() ? speakerHint.trim() : null;
  const lines: string[] = [];
  for (let line of decodeEntities(raw).split('\n')) {
    line = stripRuby(line.replace(/　/g, ' ').trim()).trim();
    line = line.replace(DIALOGUE_DASH, '');
    if (!line) continue;
    const paren = LEADING_PAREN_SPEAKER.exec(line);
    if (paren && !SFX_WORDS.test(paren[1]!) && !WHOLE_PAREN_LINE.test(line)) {
      speaker ??= paren[1]!;
      line = paren[2]!.trim();
    } else {
      const colon = LEADING_COLON_SPEAKER.exec(line);
      if (colon && !/^\d+$/.test(colon[1]!)) {
        speaker ??= colon[1]!;
        line = colon[2]!.trim();
      }
    }
    if (line) lines.push(line);
  }
  const text = lines.join('\n');
  return { text, speaker, nonDialogue: !hasWordChars(dialogueText(text)) };
}

/** Text with sound-effect / music annotations removed (for linking and coverage). */
export function dialogueText(text: string): string {
  return text
    .split('\n')
    .map((line) => {
      const t = line.trim();
      if (WHOLE_PAREN_LINE.test(t)) return '';
      if (/^[♪♫～〜\s]/.test(t) && /[♪♫]/.test(t)) return ''; // song lyrics / music cue
      return t
        .replace(/［[^］]*］|\[[^\]]*\]|【[^】]*】|〔[^〕]*〕/g, '')
        .replace(KAOMOJI, '')
        .replace(/[（(][^（）()]*[）)]/g, (m) => (SFX_WORDS.test(m.slice(1)) || /(音|声|息遣い|アナウンス)[）)]$/.test(m) ? '' : m))
        .replace(/[♪♫]/g, '')
        .trim();
    })
    .filter(Boolean)
    .join('\n');
}

/** Does the string contain any kana, kanji, latin letter or digit? */
export function hasWordChars(text: string): boolean {
  return /[\p{L}\p{N}]/u.test(text);
}
