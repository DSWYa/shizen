/**
 * Lexicon linker: greedy longest-match segmentation of subtitle text against
 * the SHIZEN vocabulary (written forms, readings, alternates and approximate
 * inflections from ./inflect.ts).
 *
 * This is an approximation, not a tokenizer: unknown words are grouped into
 * runs of the same script, and kana-only text can match the wrong entry
 * (e.g. a homophone). Concatenating the surfaces of the returned tokens always
 * reproduces the input exactly, so the UI can render from tokens.
 */
import type { SentenceToken } from '../types';
import { inflect } from './inflect';
import type { LexiconEntry } from './types';

/** Katakana → hiragana, one UTF-16 unit for one, so indices stay aligned. */
export function kataToHira(text: string): string {
  let out = '';
  for (const ch of text) {
    const c = ch.charCodeAt(0);
    out += c >= 0x30a1 && c <= 0x30f6 ? String.fromCharCode(c - 0x60) : ch;
  }
  return out;
}

const KANA_ONLY = /^[぀-ゟ゠-ヿー]+$/;

/** Bracketed sound-effect spans and music marks; kept as one unlinked token each. */
const SFX_SPAN = /［[^］\n]*］|\[[^\]\n]*\]|【[^】\n]*】|〔[^〕\n]*〕|[♪♫]+/y;

export function isSfxSurface(surface: string): boolean {
  return /^[［[【〔♪♫]/.test(surface);
}

/** True for tokens that are words (not punctuation, whitespace or SFX markup). */
export function isWordToken(token: SentenceToken): boolean {
  return /[\p{L}\p{N}]/u.test(token.surface) && !isSfxSurface(token.surface);
}

/**
 * Can a word written in kanji also be found by its kana reading? Not for numbers
 * (二 would match the particle に, 三 the suffix さん, 五 the prefix ご), counters
 * and suffixes (分 would match the interjection フン), and not
 * for one-kana readings, which are almost always particles.
 */
export function readingIsSafe(entry: LexiconEntry): boolean {
  if (!entry.reading || entry.reading === entry.written) return false;
  if (entry.pos === 'numeral' || entry.pos === 'counter' || entry.pos === 'suffix') return false;
  return [...entry.reading].length > 1;
}

type Rank = 0 | 1 | 2 | 3; // 0 written/alternate, 1 inflected written, 2 reading, 3 inflected reading

interface Candidate {
  entry: LexiconEntry;
  reading: string;
  rank: Rank;
}

export interface Linker {
  link(text: string): SentenceToken[];
  /** Number of distinct match keys (for diagnostics). */
  size: number;
}

function charClass(ch: string): string {
  if (/[぀-ゟ]/.test(ch)) return 'hira';
  if (/[゠-ヿー]/.test(ch)) return 'kata';
  if (/[㐀-鿿豈-﫿々〆ヶ]/.test(ch)) return 'kanji';
  if (/[\p{L}\p{N}]/u.test(ch)) return 'latin';
  if (/\s/.test(ch)) return 'space';
  return 'punct:' + ch; // each punctuation mark stands alone
}

/** Build a reusable linker for a lexicon. Build once per lexicon; linking is O(n · maxKeyLength). */
export function buildLinker(lexicon: readonly LexiconEntry[]): Linker {
  const table = new Map<string, Candidate[]>();
  let maxLen = 1;
  const add = (surface: string, reading: string, entry: LexiconEntry, rank: Rank) => {
    if (!surface) return;
    const key = kataToHira(surface);
    const list = table.get(key) ?? [];
    if (list.some((c) => c.entry.id === entry.id && c.rank <= rank)) return;
    list.push({ entry, reading, rank });
    table.set(key, list);
    maxLen = Math.max(maxLen, key.length);
  };
  for (const entry of lexicon) {
    for (const f of inflect(entry.written, entry.reading, entry.pos)) add(f.surface, f.reading, entry, f.base ? 0 : 1);
    for (const alt of entry.alternates ?? []) {
      for (const f of inflect(alt, entry.reading, entry.pos)) add(f.surface, f.reading, entry, f.base ? 0 : 1);
    }
    if (readingIsSafe(entry)) {
      for (const f of inflect(entry.reading, entry.reading, entry.pos)) add(f.surface, f.reading, entry, f.base ? 2 : 3);
    }
  }

  const choose = (cands: Candidate[]): Candidate | null => {
    const best = Math.min(...cands.map((c) => c.rank));
    const top = cands.filter((c) => c.rank === best);
    const ids = new Set(top.map((c) => c.entry.id));
    if (ids.size === 1) return top[0]!;
    if (best <= 1) return top[0]!; // same written form for two entries: first in lexicon order
    // Kana-only homophones (かみ: 紙/髪/神): prefer the single entry normally written in kana.
    const kanaWritten = top.filter((c) => KANA_ONLY.test(c.entry.written));
    return kanaWritten.length === 1 ? kanaWritten[0]! : null;
  };

  const link = (text: string): SentenceToken[] => {
    const norm = kataToHira(text);
    const tokens: SentenceToken[] = [];
    let pending = '';
    let pendingClass = '';
    const flush = () => {
      if (pending) tokens.push({ surface: pending });
      pending = '';
      pendingClass = '';
    };
    let i = 0;
    while (i < text.length) {
      SFX_SPAN.lastIndex = i;
      const sfx = SFX_SPAN.exec(text);
      if (sfx) {
        flush();
        tokens.push({ surface: sfx[0] });
        i += sfx[0].length;
        continue;
      }
      let matched = false;
      for (let len = Math.min(maxLen, text.length - i); len >= 1; len--) {
        const cands = table.get(norm.slice(i, i + len));
        if (!cands) continue;
        const pick = choose(cands);
        const surface = text.slice(i, i + len);
        flush();
        if (pick) tokens.push({ surface, reading: pick.reading, vocabId: pick.entry.id });
        else tokens.push({ surface, reading: cands[0]!.reading }); // ambiguous homophone: segmented, not linked
        i += len;
        matched = true;
        break;
      }
      if (matched) continue;
      const cp = String.fromCodePoint(text.codePointAt(i)!);
      const cls = charClass(cp);
      if (cls !== pendingClass || cls.startsWith('punct:')) flush();
      pending += cp;
      pendingClass = cls;
      i += cp.length;
    }
    flush();
    return tokens;
  };

  return { link, size: table.size };
}

/** One-shot convenience; prefer `buildLinker` when linking many segments. */
export function linkText(text: string, lexicon: readonly LexiconEntry[]): SentenceToken[] {
  return buildLinker(lexicon).link(text);
}
