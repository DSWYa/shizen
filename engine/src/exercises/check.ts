/**
 * Rule-based answer checking.
 *
 * HONESTY NOTE: this is approximate. It normalises spelling (romaji, kana,
 * width, punctuation, long vowels, known kanji words), accepts listed
 * alternates, and localises differences to sentence components so it never
 * fails a whole sentence for one part. It does not parse Japanese. When it
 * is unsure, it returns a suggested grade and the learner can override it
 * (Exercise.grading 'auto_then_self').
 *
 * Spans in `errors[].span` are [start, end) code-unit offsets into the
 * closest expected answer's surface (the Japanese as written in the answer),
 * not into the learner's input.
 */
import { toHiragana } from 'wanakana';
import type { ContentIndex } from '../content-index';
import type { AnswerCheck, ErrorCategory, Exercise, Grade, Register, Scenario, SentenceToken } from '../types';
import {
  align,
  editDistance,
  comparisonKey,
  hasJapanese,
  hasKanji,
  katakanaToHiragana,
  normalizeEnglish,
  normalizeSurface,
  toComparableKana,
  type Lexicon,
} from './normalize';

export const PARTICLES: ReadonlySet<string> = new Set([
  'は', 'が', 'を', 'に', 'で', 'と', 'も', 'の', 'へ', 'か', 'から', 'まで', 'より', 'や', 'ね', 'よ', 'けど',
]);

/** Endings that mark an inflected (conjugating) form. */
const INFLECTED_END = /(ます|ました|ません|ませんでした|です|でした|たい|ない|なかった|かった|くて|って|んで|いて|して|た|だ|る|う|く|い)$/;

export interface CheckOptions {
  /** Bundled content, used to read kanji words in the learner's input and to spot kana look-alikes. */
  content?: ContentIndex;
}

type ErrorEntry = AnswerCheck['errors'][number];

/** True when checkAnswer can judge this exercise (it has expected answers). */
export const canAutoCheck = (exercise: Exercise): boolean => exercise.answers.length > 0;

function buildLexicon(tokens: readonly SentenceToken[], content?: ContentIndex): Map<string, string> {
  const lex = new Map<string, string>();
  if (content) {
    for (const v of content.bundle.vocabulary) {
      for (const form of [v.written, ...(v.alternates ?? [])]) if (!lex.has(form) && form !== v.reading) lex.set(form, v.reading);
    }
  }
  // Sentence tokens are the most specific readings (e.g. 何 = なん here), so they win.
  for (const t of tokens) if (t.reading) lex.set(t.surface, t.reading);
  return lex;
}

interface AnswerToken {
  surface: string;
  kana: string;
  start: number; // offset in answer surface
  end: number;
  token?: SentenceToken;
}

/** Pseudo-tokens from content vocabulary, for answers without a sentence (scenarios). */
function vocabTokens(content?: ContentIndex): SentenceToken[] {
  if (!content) return [];
  const out: SentenceToken[] = [];
  for (const v of content.bundle.vocabulary) {
    for (const form of new Set([v.written, v.reading, ...(v.alternates ?? [])])) {
      // Very short kana forms (これ, はい) would swallow particles; skip them.
      if (!hasKanji(form) && [...form].length <= 2) continue;
      out.push({ surface: form, reading: v.reading, vocabId: v.id });
    }
  }
  return out;
}

/**
 * Split an answer into components: greedy longest match against the
 * exercise sentence's tokens (or content vocabulary when there is no
 * sentence). Unmatched particles stand alone; other unmatched characters are
 * merged into runs.
 */
function tokenizeAnswer(answer: string, exercise: Exercise, lexicon: Lexicon, content?: ContentIndex): AnswerToken[] {
  const kanaOf = (surface: string, tok?: SentenceToken) => comparisonKey(toComparableKana(tok?.reading ?? surface, lexicon, false));
  const single = exercise.type === 'form_recall' || exercise.type === 'kanji_reading' || exercise.type === 'meaning_recall';
  const tokens = exercise.sentence
    ? exercise.sentence.tokens.filter((t) => normalizeSurface(t.surface).length > 0)
    : vocabTokens(content);
  if (single || tokens.length === 0) {
    const itemTok: SentenceToken = exercise.itemId.startsWith('v:') ? { surface: answer, vocabId: exercise.itemId } : { surface: answer };
    return [{ surface: answer, kana: kanaOf(answer), start: 0, end: answer.length, token: itemTok }];
  }
  const sorted = [...tokens].sort((a, b) => b.surface.length - a.surface.length);
  const out: AnswerToken[] = [];
  let i = 0;
  outer: while (i < answer.length) {
    for (const t of sorted) {
      if (answer.startsWith(t.surface, i)) {
        out.push({ surface: t.surface, kana: kanaOf(t.surface, t), start: i, end: i + t.surface.length, token: t });
        i += t.surface.length;
        continue outer;
      }
    }
    const ch = answer[i]!;
    out.push({ surface: ch, kana: kanaOf(ch), start: i, end: i + 1 });
    i++;
  }
  const merged: AnswerToken[] = [];
  const loose = (x: AnswerToken) => !x.token && !PARTICLES.has(x.kana);
  for (const t of out) {
    const last = merged[merged.length - 1];
    if (last && loose(last) && loose(t) && t.kana) {
      last.surface += t.surface;
      last.kana += t.kana;
      last.end = t.end;
    } else merged.push(t);
  }
  return merged.filter((t) => t.kana.length > 0);
}

/**
 * How romaji typists spell the answer: particles は/へ/を as wa/e/o, and the
 * greetings こんにちは/こんばんは with わ.
 */
function phoneticKana(tokens: AnswerToken[]): string {
  return tokens
    .map((t) => {
      if (!t.token?.vocabId && t.kana === 'は') return 'わ';
      if (!t.token?.vocabId && t.kana === 'へ') return 'え';
      if (!t.token?.vocabId && t.kana === 'を') return 'お';
      if (/^こん(にち|ばん)は$/.test(t.kana)) return t.kana.slice(0, -1) + 'わ';
      return t.kana;
    })
    .join('');
}

const isParticleToken = (t: AnswerToken) => PARTICLES.has(t.kana) && !t.token?.vocabId;

function isInflecting(t: AnswerToken, content?: ContentIndex): boolean {
  const pos = t.token?.vocabId ? content?.vocab.get(t.token.vocabId)?.pos : undefined;
  if (pos && /^(verb|adjective)/.test(pos)) return true;
  if (pos && pos !== 'expression') return false;
  return INFLECTED_END.test(t.kana) && t.kana.length >= 2;
}

const targets = (t: AnswerToken, itemId: string) =>
  t.token?.vocabId === itemId || (t.token?.grammarIds ?? []).includes(itemId);

interface ComponentDiff {
  token: AnswerToken;
  edits: number;
  got: string;
  /** Extra material the learner inserted between components (token is a zero-width marker). */
  extra?: boolean;
}

function diffComponents(answerTokens: AnswerToken[], inputKana: string): ComponentDiff[] {
  const expected = answerTokens.map((t) => t.kana).join('');
  const owner: number[] = [];
  const tokenEnd: number[] = [];
  let pos = 0;
  answerTokens.forEach((t, ti) => {
    const len = [...t.kana].length;
    for (let k = 0; k < len; k++) owner.push(ti);
    pos += len;
    tokenEnd.push(pos);
  });
  const diffs = answerTokens.map((token) => ({ token, edits: 0, inputIdx: [] as number[] }));
  const extras: { after: number; idx: number[] }[] = [];
  let pending: { after: number; idx: number[] } | null = null;
  let prevA: number | undefined;
  for (const op of align(expected, inputKana)) {
    if (op.op === 'ins') {
      const atBoundary = prevA === undefined || prevA + 1 === tokenEnd[owner[prevA]!];
      if (atBoundary) {
        pending ??= { after: prevA === undefined ? -1 : owner[prevA]!, idx: [] };
        pending.idx.push(op.b!);
      } else {
        const d = diffs[owner[prevA!]!]!;
        d.edits++;
        d.inputIdx.push(op.b!);
      }
      continue;
    }
    if (pending) {
      extras.push(pending);
      pending = null;
    }
    prevA = op.a!;
    const d = diffs[owner[op.a!]!]!;
    if (op.op !== 'match') d.edits++;
    if (op.b !== undefined) d.inputIdx.push(op.b);
  }
  if (pending) extras.push(pending);
  const inputChars = [...inputKana];
  const slice = (idx: number[]) => (idx.length ? inputChars.slice(Math.min(...idx), Math.max(...idx) + 1).join('') : '');
  const out: ComponentDiff[] = diffs.map((d) => ({ token: d.token, edits: d.edits, got: slice(d.inputIdx) }));
  for (const e of extras) {
    const at = e.after >= 0 ? answerTokens[e.after]!.end : 0;
    out.push({ token: { surface: '', kana: '', start: at, end: at }, edits: e.idx.length, got: slice(e.idx), extra: true });
  }
  return out;
}

const commonPrefix = (a: string, b: string) => {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
};

function classify(d: ComponentDiff, content?: ContentIndex): { category: ErrorCategory; note: string } {
  if (d.extra) {
    return PARTICLES.has(d.got)
      ? { category: 'particle', note: `No particle needed here (you wrote ${d.got}).` }
      : { category: 'grammar', note: `Extra: ${d.got}.` };
  }
  const exp = d.token.surface;
  const shown = hasKanji(exp) && d.token.token?.reading ? `${exp} (${d.token.token.reading})` : exp;
  if (isParticleToken(d.token)) {
    if (!d.got) return { category: 'particle', note: `Missing particle ${exp}.` };
    return { category: 'particle', note: PARTICLES.has(d.got) ? `Particle: ${exp}, not ${d.got}.` : `Check the particle here: ${exp}.` };
  }
  if (d.edits <= 1 && [...d.token.kana].length >= 3 && d.got) {
    return { category: 'typo', note: `Small typo: ${shown}.` };
  }
  const len = [...d.token.kana].length;
  if (d.got && isInflecting(d.token, content) && commonPrefix(d.got, d.token.kana) >= Math.max(1, len - 4) && commonPrefix(d.got, d.token.kana) >= len / 2) {
    return { category: 'conjugation', note: `Right word, check the form: ${shown}.` };
  }
  if (!d.got) return { category: 'vocabulary', note: `Missing: ${shown}.` };
  return { category: 'vocabulary', note: `Expected ${shown} here.` };
}

const result = (correct: boolean, suggestedGrade: Grade, errors: ErrorEntry[] = [], matched?: string): AnswerCheck =>
  matched !== undefined ? { correct, suggestedGrade, errors, matched } : { correct, suggestedGrade, errors };

/** Polite ending dropped: "アニメが好き" for "アニメが好きです". Correct, with a register note. */
function politenessVariant(inputKana: string, answerKana: string): ErrorEntry | null {
  for (const ending of ['ですか', 'です']) {
    if (answerKana.endsWith(ending) && answerKana.length > ending.length && inputKana === answerKana.slice(0, -ending.length)) {
      return {
        category: 'register',
        note: ending === 'ですか'
          ? 'Casual question (no です か): fine with friends; use ですか with strangers and staff.'
          : 'Casual (no です): fine with friends; keep です with strangers and staff.',
      };
    }
  }
  return null;
}

function checkJapanese(exercise: Exercise, input: string, opts: CheckOptions): AnswerCheck {
  const lexicon = buildLexicon(exercise.sentence?.tokens ?? [], opts.content);
  const inputSurface = normalizeSurface(input);
  for (const a of exercise.answers) if (normalizeSurface(a) === inputSurface) return result(true, 'good', [], a);

  const romajiInput = !hasJapanese(input);
  // Romaji typists write the particle を as "o" or "wo"; compare both as お.
  const inputKana = romajiInput ? toComparableKana(input, lexicon).replace(/を/g, 'お') : toComparableKana(input, lexicon);
  const inputFold = comparisonKey(inputKana);
  const answers = exercise.answers.map((a) => ({
    a,
    kana: romajiInput ? phoneticKana(tokenizeAnswer(a, exercise, lexicon, opts.content)) : toComparableKana(a, lexicon, false),
  }));
  for (const { a, kana } of answers) {
    if (kana === inputKana || comparisonKey(kana) === inputFold) return result(true, 'good', [], a);
  }
  for (const { a, kana } of answers) {
    const note = politenessVariant(inputKana, kana);
    if (note) return result(true, 'good', [note], a);
  }

  // Not an accepted answer: find the closest one and localise the differences.
  let best = answers[0]!;
  let bestDist = Infinity;
  for (const cand of answers) {
    const dist = editDistance(comparisonKey(cand.kana), inputFold);
    if (dist < bestDist) {
      best = cand;
      bestDist = dist;
    }
  }

  // Kana look-alikes in handwriting/kana recall.
  if (opts.content && exercise.itemId.startsWith('kana:')) {
    const k = opts.content.kana.get(exercise.itemId);
    const got = inputSurface;
    if (k?.confusables?.some((c) => c === got || katakanaToHiragana(c) === inputKana)) {
      return result(false, 'again', [{ category: 'kana_shape', note: `${k.char} and ${got} look alike. This one is ${k.char} (${k.romaji}).` }]);
    }
  }

  if (exercise.type === 'kanji_reading') {
    if (bestDist <= 1 && [...best.kana].length >= 4) {
      return result(true, 'hard', [{ category: 'typo', note: `Nearly: ${best.a}.` }]);
    }
    return result(false, 'again', [{ category: 'kanji_reading', note: `Read as ${best.a}.` }]);
  }

  const answerTokens = tokenizeAnswer(best.a, exercise, lexicon, opts.content);
  if (romajiInput) for (const t of answerTokens) t.kana = comparisonKey(phoneticKana([t]));
  const diffs = diffComponents(answerTokens, inputFold);
  // A word of 3+ kana that appears intact in the input was produced; an edit
  // charged to it is an alignment artifact from a neighbouring error (e.g. the
  // お of おねがいします pulled toward a missing おおもり), not a typo.
  const wrong = diffs.filter(
    (d) => d.edits > 0 && !(!d.extra && !isParticleToken(d.token) && [...d.token.kana].length >= 3 && inputFold.includes(d.token.kana)),
  );
  if (wrong.length === 0) {
    // Differences only from long-vowel folding etc.
    return result(true, 'good', [], best.a);
  }
  const errors: ErrorEntry[] = wrong.map((d) => {
    const c = classify(d, opts.content);
    return { category: c.category, span: [d.token.start, d.token.end] as [number, number], note: c.note };
  });

  const onlyTypos = errors.every((e) => e.category === 'typo');
  if (onlyTypos && bestDist <= 1 && [...best.kana].length >= 4) return result(true, 'hard', errors);

  // One wrong component in an otherwise right sentence is "hard", not a fail,
  // unless the wrong component is the very item being tested.
  const missedTarget = wrong.some((d) => !d.extra && targets(d.token, exercise.itemId) && classify(d, opts.content).category !== 'typo');
  const nonTypo = errors.filter((e) => e.category !== 'typo');
  if (answerTokens.length > 1 && nonTypo.length <= 1 && !missedTarget) return result(false, 'hard', errors);
  return result(false, 'again', errors);
}

function checkLatin(exercise: Exercise, input: string): AnswerCheck {
  // Kana recognition: answers are romaji; accept any romanisation wanakana maps to the same kana.
  if (exercise.itemId.startsWith('kana:')) {
    const target = katakanaToHiragana(exercise.itemId.slice(5));
    const got = katakanaToHiragana(toHiragana(normalizeSurface(input)));
    if (got === target) return result(true, 'good', [], exercise.answers[0]);
    if (target === 'を' && got === 'お') {
      return result(true, 'good', [{ category: 'typo', note: 'を is pronounced "o" but romanised "wo".' }], exercise.answers[0]);
    }
    return result(false, 'again', [{ category: 'kana_shape', note: `This is ${exercise.itemId.slice(5)} (${exercise.answers[0]}).` }]);
  }

  const inp = normalizeEnglish(input);
  if (!inp) return result(false, 'again', [{ category: 'vocabulary', note: 'No answer given.' }]);
  const alts = exercise.answers.flatMap((a) => [a, ...a.split(/[,;/]| or /)]).map(normalizeEnglish).filter(Boolean);
  const words = (s: string) => s.split(' ').filter((w) => w.length > 2 || /\d/.test(w));
  for (const alt of alts) {
    if (alt === inp) return result(true, 'good', [], alt);
  }
  for (const alt of alts) {
    const aw = words(alt);
    const iw = new Set(words(inp));
    const shared = aw.filter((w) => iw.has(w)).length;
    if (aw.length > 0 && shared / aw.length >= 0.5 && shared >= Math.min(2, aw.length)) {
      return result(true, 'good', [], alt);
    }
  }
  let best = Infinity;
  for (const alt of alts) best = Math.min(best, editDistance(alt, inp));
  if (best <= (inp.length >= 10 ? 2 : 1) && inp.length >= 4) {
    return result(true, 'hard', [{ category: 'typo', note: 'Close: check the spelling.' }]);
  }
  return result(false, 'again', [{ category: 'vocabulary', note: `Expected: ${exercise.answers.slice(0, 2).join(' / ')}. If you meant the same thing, mark it correct.` }]);
}

/**
 * Check a learner's answer. For exercises with no expected answers
 * (self-graded read/listen), returns a neutral result; use the learner's
 * self-grade instead (see canAutoCheck).
 */
export function checkAnswer(exercise: Exercise, input: string, opts: CheckOptions = {}): AnswerCheck {
  if (!canAutoCheck(exercise)) return result(false, 'good', []);
  if (!normalizeSurface(input)) return result(false, 'again', [{ category: 'vocabulary', note: 'No answer given.' }]);
  const japanese = exercise.answers.some(hasJapanese);
  return japanese ? checkJapanese(exercise, input, opts) : checkLatin(exercise, input);
}

// ---------------------------------------------------------------------------
// Scenario turns
// ---------------------------------------------------------------------------

export type ScenarioTurn = Scenario['turns'][number];

export interface ScenarioMatch {
  /** Index into turn.accepted of the matched answer, or null. */
  matchedIndex: number | null;
  /** The accepted answer's explanation, if matched. */
  note?: string;
  registers?: Register[];
  check: AnswerCheck;
}

const SLOT_RE = /\{[a-z]+\}/;
const SLOT_SPLIT_RE = /\{[a-z]+\}/g;

/**
 * Match a learner response against a scenario turn's accepted answers.
 * Slots like {name} or {country} accept any non-empty text. Falls back to
 * component-level feedback against the closest accepted answer.
 */
export function checkScenarioResponse(turn: ScenarioTurn, input: string, opts: CheckOptions = {}): ScenarioMatch {
  const accepted = turn.accepted ?? [];
  const lexicon = buildLexicon([], opts.content);
  const inputKana = comparisonKey(toComparableKana(input, lexicon));
  for (const [i, a] of accepted.entries()) {
    if (!SLOT_RE.test(a.ja)) continue;
    const parts = a.ja.split(SLOT_SPLIT_RE).map((p) => comparisonKey(toComparableKana(p, lexicon, false)));
    const re = new RegExp('^' + parts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+?)') + '$');
    if (re.test(inputKana)) return { matchedIndex: i, note: a.note, registers: a.registers, check: result(true, 'good', [], a.ja) };
  }
  const plain = accepted.map((a, i) => ({ a, i })).filter(({ a }) => !SLOT_RE.test(a.ja));
  const exercise: Exercise = {
    id: 'scenario', type: 'conversation_turn', itemId: '', skill: 'spoken_production', instruction: turn.en,
    prompt: { en: turn.en }, sentence: null, answers: plain.map(({ a }) => a.ja), grading: 'auto_then_self', scriptStage: 'kanji',
  };
  if (plain.length === 0) {
    return { matchedIndex: null, check: result(false, 'again', [{ category: 'vocabulary', note: 'Try the pattern shown in the examples.' }]) };
  }
  const check = checkAnswer(exercise, input, opts);
  if (check.correct && check.matched !== undefined) {
    const hit = plain.find(({ a }) => a.ja === check.matched);
    if (hit) return { matchedIndex: hit.i, note: hit.a.note, registers: hit.a.registers, check };
  }
  return { matchedIndex: null, check };
}
