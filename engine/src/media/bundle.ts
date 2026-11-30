/**
 * Import bundles (`*.shizen.json`) written by the local Python pipeline
 * (scripts/media: `shizen-media tokenize`). See docs/architecture/media.md.
 */
import type { MediaRow, SentenceToken, TokenGloss } from '../types';
import { buildLinker, kataToHira, readingIsSafe } from './link';
import { cleanCueText } from './normalize';
import type { LexiconEntry, ParsedSegment } from './types';

export const BUNDLE_KIND = 'shizen-media-bundle';
export const BUNDLE_VERSION = 1;

export interface BundleToken {
  surface: string;
  /** Hiragana reading of the surface. */
  reading?: string;
  /** Dictionary form (SudachiPy dictionary_form). */
  lemma?: string;
  /** Hiragana reading of the lemma, when known. */
  lemma_reading?: string;
  /** Coarse part of speech (first Sudachi POS field, e.g. 動詞). */
  pos?: string;
  /** JMdict meaning added by the media tool. */
  gloss?: TokenGloss;
}

export interface BundleSegment {
  idx: number;
  start_ms: number | null;
  end_ms: number | null;
  text: string;
  speaker: string | null;
  tokens: BundleToken[] | null;
  /** English line from the release's own subtitles, matched by time (see MediaBundle.translation). */
  translation: string | null;
}

export interface BundleTranslation {
  language: string;
  /** "embedded": a text subtitle track inside the video file; "file": a subtitle file beside it. */
  source: 'embedded' | 'file';
  /** Track title or file name. */
  label: string;
}

export interface MediaBundle {
  kind: typeof BUNDLE_KIND;
  version: number;
  generator: string;
  tokenizer: string | null;
  source: { file: string; format: NonNullable<MediaRow['transcript_format']> };
  /** True when the text came from speech recognition (may contain errors / hallucinations). */
  machine_transcript: boolean;
  /** Set when segments carry English line translations. */
  translation: BundleTranslation | null;
  segments: BundleSegment[];
}

export type BundleParse = { ok: true; bundle: MediaBundle } | { ok: false; error: string };

const FORMATS = new Set(['srt', 'vtt', 'ass', 'txt', 'whisper']);
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const numOrNull = (x: unknown) => x === null || x === undefined || (typeof x === 'number' && Number.isFinite(x));

function parseGloss(x: unknown): TokenGloss | undefined {
  if (!isObj(x) || typeof x.w !== 'string' || !Array.isArray(x.m)) return undefined;
  const m = x.m.filter((v): v is string => typeof v === 'string' && v.length > 0).slice(0, 3);
  if (m.length === 0) return undefined;
  return { id: String(x.id ?? ''), w: x.w, r: typeof x.r === 'string' ? x.r : '', m };
}

function parseTranslation(x: unknown): BundleTranslation | null {
  if (!isObj(x) || typeof x.label !== 'string') return null;
  return {
    language: typeof x.language === 'string' ? x.language : 'en',
    source: x.source === 'file' ? 'file' : 'embedded',
    label: x.label,
  };
}

/** Validate a parsed JSON value (or a JSON string) as a MediaBundle. */
export function parseBundle(input: unknown): BundleParse {
  let data = input;
  if (typeof input === 'string') {
    try { data = JSON.parse(input.replace(/^﻿/, '')); } catch { return { ok: false, error: 'Not valid JSON.' }; }
  }
  if (!isObj(data) || data.kind !== BUNDLE_KIND) return { ok: false, error: `Not a SHIZEN media bundle (expected kind "${BUNDLE_KIND}").` };
  if (data.version !== BUNDLE_VERSION) return { ok: false, error: `Unsupported bundle version ${String(data.version)} (this app reads version ${BUNDLE_VERSION}).` };
  const source = data.source;
  if (!isObj(source) || typeof source.file !== 'string' || !FORMATS.has(String(source.format))) return { ok: false, error: 'Bundle "source" is missing or has an unknown format.' };
  if (!Array.isArray(data.segments)) return { ok: false, error: 'Bundle has no "segments" array.' };
  const segments: BundleSegment[] = [];
  for (const [i, s] of data.segments.entries()) {
    if (!isObj(s) || typeof s.text !== 'string' || !numOrNull(s.start_ms) || !numOrNull(s.end_ms)) {
      return { ok: false, error: `Segment ${i} is malformed.` };
    }
    let tokens: BundleToken[] | null = null;
    if (Array.isArray(s.tokens)) {
      tokens = [];
      for (const t of s.tokens) {
        if (!isObj(t) || typeof t.surface !== 'string') return { ok: false, error: `Segment ${i} has a malformed token.` };
        const str = (k: string) => (typeof t[k] === 'string' ? (t[k] as string) : undefined);
        const gloss = parseGloss(t.gloss);
        tokens.push({ surface: t.surface, reading: str('reading'), lemma: str('lemma'), lemma_reading: str('lemma_reading'), pos: str('pos'), ...(gloss ? { gloss } : {}) });
      }
    }
    segments.push({
      idx: typeof s.idx === 'number' ? s.idx : i,
      start_ms: (s.start_ms as number | null | undefined) ?? null,
      end_ms: (s.end_ms as number | null | undefined) ?? null,
      text: s.text,
      speaker: typeof s.speaker === 'string' && s.speaker ? s.speaker : null,
      tokens,
      translation: typeof s.translation === 'string' && s.translation.trim() ? s.translation.trim() : null,
    });
  }
  return {
    ok: true,
    bundle: {
      kind: BUNDLE_KIND,
      version: BUNDLE_VERSION,
      generator: typeof data.generator === 'string' ? data.generator : 'unknown',
      tokenizer: typeof data.tokenizer === 'string' ? data.tokenizer : null,
      source: { file: source.file.split(/[\\/]/).pop()!, format: source.format as MediaBundle['source']['format'] },
      machine_transcript: data.machine_transcript === true || source.format === 'whisper',
      translation: parseTranslation(data.translation),
      segments,
    },
  };
}

const hasKanji = (s: string) => /[一-鿿々]/.test(s);
const FUNCTION_POS = new Set(['助詞', '助動詞', '接尾辞', '接頭辞', '補助記号', '記号', '空白']);

/** Lemma-based lookup: Sudachi lemmas make inflected forms link exactly. */
export function buildLemmaIndex(lexicon: readonly LexiconEntry[]) {
  const byWritten = new Map<string, LexiconEntry>();
  const byReading = new Map<string, Set<string>>();
  for (const e of lexicon) {
    for (const w of [e.written, ...(e.alternates ?? [])]) {
      const k = kataToHira(w);
      if (!byWritten.has(k)) byWritten.set(k, e);
    }
    if (!readingIsSafe(e)) continue;
    const r = kataToHira(e.reading);
    byReading.set(r, (byReading.get(r) ?? new Set()).add(e.id));
  }
  return (lemma: string | undefined, lemmaReading: string | undefined, pos?: string): string | undefined => {
    // Particles and auxiliaries are grammar, not vocabulary: the ない of 食べない stays part
    // of the verb, and a sentence-final わ is not the stylized わ of character speech.
    if (pos === '助詞' || pos === '助動詞') return undefined;
    if (lemma) {
      const hit = byWritten.get(kataToHira(lemma));
      // Same spelling, different word: 人 read ひと is not the counter 人 (にん).
      if (hit && !(lemmaReading && hasKanji(hit.written) && kataToHira(lemmaReading) !== kataToHira(hit.reading))) return hit.id;
    }
    // Match by sound only for content words written in kana: a kanji lemma we don't list is a
    // different word (橋 is not 箸), and particles/suffixes are never vocabulary by reading.
    if (pos && FUNCTION_POS.has(pos)) return undefined;
    if (lemma && hasKanji(lemma)) return undefined;
    // A katakana lemma (フン, ドン) is a loanword or a sound, not a kanji word spelled out.
    const katakana = !!lemma && /^[ァ-ヺー]+$/.test(lemma);
    for (const r of [lemmaReading, lemma]) {
      if (!r) continue;
      const ids = byReading.get(kataToHira(r));
      if (katakana) return undefined;
      if (ids && ids.size === 1) return [...ids][0];
    }
    return undefined;
  };
}

/**
 * Fixed phrases (はじめまして, よろしくお願いします, いらっしゃいませ) are split by
 * Sudachi into several tokens, so they can't be found by lemma. This index maps
 * every written form, alternate and reading of the lexicon to its id, for
 * longest-match over runs of 2+ consecutive token surfaces.
 */
export function buildPhraseIndex(lexicon: readonly LexiconEntry[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const e of lexicon) {
    for (const f of [e.written, ...(e.alternates ?? []), e.reading]) {
      const k = kataToHira(f);
      if (k && !m.has(k)) m.set(k, e.id);
    }
  }
  return m;
}

const MAX_PHRASE_TOKENS = 8;

/** Length (in tokens) and id of the longest phrase starting at `i`, if any spans 2+ tokens. */
function matchPhrase(tokens: readonly BundleToken[], i: number, phrases: ReadonlyMap<string, string>): { n: number; id: string } | null {
  // A phrase never starts on a particle or auxiliary: な (だ) + ん (の) is the explanatory
  // なんだ, not 何 (なん), even though the surfaces join to an alternate spelling.
  if (FUNCTION_POS.has(tokens[i]!.pos ?? '')) return null;
  let surface = kataToHira(tokens[i]!.surface);
  let best: { n: number; id: string } | null = null;
  for (let j = i + 1; j < tokens.length && j - i < MAX_PHRASE_TOKENS; j++) {
    surface += kataToHira(tokens[j]!.surface);
    const id = phrases.get(surface);
    if (id) best = { n: j - i + 1, id };
  }
  return best;
}

const CONJUGATING = new Set(['動詞', '形容詞', '助動詞']);
const TE_PARTICLES = new Set(['て', 'で', 'ちゃ', 'じゃ', 'たり', 'だり', 'ば']);

/** Is `t` an auxiliary / conjunctive particle that continues the previous conjugating word? */
function isConjugationTail(t: BundleToken, prevPos: string | undefined): boolean {
  if (!prevPos || !CONJUGATING.has(prevPos)) return false;
  if (t.pos === '助動詞') return true;
  return t.pos === '助詞' && TE_PARTICLES.has(t.surface);
}

export interface BundleImport {
  segments: (ParsedSegment & { tokens: SentenceToken[]; translation: string | null; sourceTokens: BundleToken[] | null })[];
  /** Segments whose bundle tokens did not reproduce the text and were re-linked with the lexicon linker. */
  relinked: number;
}

/**
 * Bump whenever the linking rules below change, so stored media is re-linked
 * (see `lexiconFingerprint`).
 */
export const LINKER_VERSION = 4; // 4: carry JMdict glosses onto tokens

/**
 * Link one segment. Sudachi tokens (when they reproduce the text) are linked by
 * lemma; otherwise the in-browser lexicon linker is used. `fromSource` says which.
 */
export type SegmentLinker = (text: string, sourceTokens: readonly BundleToken[] | null | undefined) => { tokens: SentenceToken[]; fromSource: boolean };

export function createSegmentLinker(lexicon: readonly LexiconEntry[]): SegmentLinker {
  const lookup = buildLemmaIndex(lexicon);
  const phrases = buildPhraseIndex(lexicon);
  const linker = buildLinker(lexicon);
  return (text, src) => {
    if (!src || src.map((t) => t.surface).join('') !== text) return { tokens: linker.link(text), fromSource: false };
    const tokens: SentenceToken[] = [];
    let prevPos: string | undefined;
    for (let i = 0; i < src.length; i++) {
      const t = src[i]!;
      const phrase = matchPhrase(src, i, phrases);
      if (phrase) {
        const run = src.slice(i, i + phrase.n);
        tokens.push({
          surface: run.map((x) => x.surface).join(''),
          reading: run.map((x) => kataToHira(x.reading ?? x.surface)).join(''),
          vocabId: phrase.id,
        });
        prevPos = undefined; // a fixed phrase is not conjugated further
        i += phrase.n - 1;
        continue;
      }
      // The CLI only writes lemma_reading when the lemma differs from the surface.
      const vocabId = lookup(t.lemma, t.lemma_reading ?? (t.lemma === t.surface ? t.reading : undefined), t.pos);
      const prev = tokens[tokens.length - 1];
      // Fold auxiliaries into the verb/adjective they conjugate (食べ+まし+た → 食べました),
      // matching how the in-browser linker treats inflected forms.
      if (prev && !vocabId && isConjugationTail(t, prevPos)) {
        prev.surface += t.surface;
        if (prev.reading !== undefined) prev.reading += kataToHira(t.reading ?? t.surface);
        continue;
      }
      const tok: SentenceToken = { surface: t.surface };
      if (t.reading) tok.reading = kataToHira(t.reading);
      if (vocabId) tok.vocabId = vocabId;
      if (t.gloss) tok.gloss = t.gloss;
      tokens.push(tok);
      prevPos = t.pos;
    }
    return { tokens, fromSource: true };
  };
}

/**
 * A short fingerprint of everything linking depends on: the lexicon's ids,
 * spellings, readings and parts of speech, plus LINKER_VERSION. When it changes,
 * stored media should be re-linked.
 */
export function lexiconFingerprint(lexicon: readonly LexiconEntry[]): string {
  let h = 0x811c9dc5;
  const feed = (str: string) => {
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
  };
  feed(`v${LINKER_VERSION}|`);
  for (const e of [...lexicon].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))) {
    feed(`${e.id}|${e.written}|${e.reading}|${(e.alternates ?? []).join(',')}|${e.pos ?? ''};`);
  }
  return `${LINKER_VERSION}-${lexicon.length}-${h.toString(36)}`;
}

/**
 * Turn bundle segments into segments with linked SentenceTokens.
 * Sudachi tokens are linked by lemma; segments without usable tokens fall
 * back to the in-browser lexicon linker. The Sudachi tokens are returned as
 * `sourceTokens` so the app can store them and re-link when the course grows.
 */
export function importBundleSegments(bundle: MediaBundle, lexicon: readonly LexiconEntry[]): BundleImport {
  const link = createSegmentLinker(lexicon);
  let relinked = 0;
  const segments = [...bundle.segments]
    .sort((a, b) => (a.start_ms ?? Infinity) - (b.start_ms ?? Infinity) || a.idx - b.idx)
    .map((s, idx) => {
      const nonDialogue = cleanCueText(s.text).nonDialogue;
      const { tokens, fromSource } = link(s.text, s.tokens);
      if (!fromSource) relinked++;
      return {
        idx, start_ms: s.start_ms, end_ms: s.end_ms, text: s.text, speaker: s.speaker, nonDialogue, tokens,
        translation: s.translation, sourceTokens: fromSource ? s.tokens : null,
      };
    });
  return { segments, relinked };
}
