/**
 * Text normalisation for answer checking. Approximate by design: these rules
 * make equivalent spellings compare equal; they do not understand Japanese.
 */
import { isRomaji, toHiragana } from 'wanakana';
import { isKanjiChar } from '../content-index';

/** Punctuation, brackets and whitespace ignored when comparing answers. */
const PUNCT = /[\s　。、，．,.!?！？「」『』（）()［］[\]【】・…‥~〜～:：;；"'“”‘’]/g;

export const JAPANESE_RE = /[぀-ヿ㐀-鿿豈-﫿々]/;

export const hasJapanese = (s: string): boolean => JAPANESE_RE.test(s);
export const hasKanji = (s: string): boolean => [...s].some(isKanjiChar);

/** NFKC (full/half width), lower-case latin, strip punctuation and spaces. */
export function normalizeSurface(s: string): string {
  return s.normalize('NFKC').toLowerCase().replace(PUNCT, '');
}

/** Katakana -> hiragana, keeping the long-vowel mark ー. */
export function katakanaToHiragana(s: string): string {
  let out = '';
  for (const ch of s) {
    const cp = ch.codePointAt(0)!;
    out += cp >= 0x30a1 && cp <= 0x30f6 ? String.fromCodePoint(cp - 0x60) : ch;
  }
  return out;
}

const VOWEL_OF: Record<string, string> = {};
for (const [vowel, row] of Object.entries({
  あ: 'あかさたなはまやらわがざだばぱぁゃ',
  い: 'いきしちにひみりぎじぢびぴぃ',
  う: 'うくすつぬふむゆるぐずづぶぷぅゅ',
  え: 'えけせてねへめれげぜでべぺぇ',
  お: 'おこそとのほもよろをごぞどぼぽぉょ',
})) {
  for (const c of row) VOWEL_OF[c] = vowel;
}

/** Replace ー with the vowel it lengthens (こーひー -> こおひい), so romaji input compares equal. */
export function foldLongVowels(kana: string): string {
  let out = '';
  for (const ch of kana) {
    if (ch === 'ー' && out.length > 0) out += VOWEL_OF[out[out.length - 1]!] ?? 'ー';
    else out += ch;
  }
  return out;
}

/**
 * Key used for all answer comparisons: long vowels folded, and 何's two
 * readings (なん／なに) unified, since both are accepted.
 */
export function comparisonKey(kana: string): string {
  return foldLongVowels(kana).replace(/なん/g, 'なに');
}

/** surface (with kanji) -> kana reading. */
export type Lexicon = ReadonlyMap<string, string>;

/** Replace known kanji-containing surfaces with their readings, longest match first. */
export function applyLexicon(s: string, lexicon: Lexicon): string {
  if (lexicon.size === 0 || !hasKanji(s)) return s;
  const keys = [...lexicon.keys()].filter(hasKanji).sort((a, b) => b.length - a.length);
  let out = '';
  let i = 0;
  outer: while (i < s.length) {
    for (const k of keys) {
      if (s.startsWith(k, i)) {
        out += lexicon.get(k)!;
        i += k.length;
        continue outer;
      }
    }
    out += s[i];
    i++;
  }
  return out;
}

/**
 * Normalise to comparable kana: surface normalisation, known kanji words to
 * readings, katakana to hiragana. Pure-romaji input is converted with
 * wanakana (so "kaado de" works), but only when `allowRomaji` is set.
 */
export function toComparableKana(s: string, lexicon: Lexicon = new Map(), allowRomaji = true): string {
  const surface = normalizeSurface(s);
  if (allowRomaji && surface && isRomaji(surface) && /[a-z]/.test(surface)) {
    // Convert before stripping spaces: "sumimasen okaikei" must not become "…senokai…" (せの).
    const spaced = s.normalize('NFKC').toLowerCase().replace(/n['\s]+(?=[aiueoy])/g, 'nn ');
    return katakanaToHiragana(normalizeSurface(toHiragana(spaced, { convertLongVowelMark: false })));
  }
  return katakanaToHiragana(normalizeSurface(applyLexicon(s.normalize('NFKC'), lexicon)));
}

/** Edit distance over code points. */
export function editDistance(a: string, b: string): number {
  const x = [...a];
  const y = [...b];
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[y.length]!;
}

export interface AlignOp {
  /** index in expected, undefined for insertions */
  a?: number;
  /** index in input, undefined for deletions */
  b?: number;
  op: 'match' | 'sub' | 'del' | 'ins';
}

/** Levenshtein alignment with backtrace (expected vs input, code points). */
export function align(expected: string, input: string): AlignOp[] {
  const x = [...expected];
  const y = [...input];
  const d: number[][] = [];
  for (let i = 0; i <= x.length; i++) {
    d[i] = [];
    for (let j = 0; j <= y.length; j++) {
      if (i === 0) d[i]![j] = j;
      else if (j === 0) d[i]![j] = i;
      else {
        d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (x[i - 1] === y[j - 1] ? 0 : 1));
      }
    }
  }
  const ops: AlignOp[] = [];
  let i = x.length;
  let j = y.length;
  // On ties prefer deletions, so input aligns as early as possible in the
  // expected text ("スミス" vs "こんばんは、スミスです" keeps スミス together).
  while (i > 0 || j > 0) {
    if (i > 0 && d[i]![j] === d[i - 1]![j]! + 1) {
      ops.push({ a: i - 1, op: 'del' });
      i--;
    } else if (i > 0 && j > 0 && d[i]![j] === d[i - 1]![j - 1]! + (x[i - 1] === y[j - 1] ? 0 : 1)) {
      ops.push({ a: i - 1, b: j - 1, op: x[i - 1] === y[j - 1] ? 'match' : 'sub' });
      i--;
      j--;
    } else {
      ops.push({ b: j - 1, op: 'ins' });
      j--;
    }
  }
  return ops.reverse();
}

/** English gloss normalisation: lower case, no parentheses, articles or leading "to". */
export function normalizeEnglish(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\b(a|an|the)\b/g, ' ')
    .replace(/^\s*to\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}
