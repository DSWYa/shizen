/**
 * Build a concrete Exercise for a StudyTask chosen by the scheduler.
 *
 * Context variety: each review picks a sentence for the item that was not
 * used recently, preferring sentences whose other words the learner already
 * knows, so the same sentence is never the only way an item is reviewed.
 */
import { toRomaji } from 'wanakana';
import { lookupItem, sentencesForItem, type ContentIndex } from '../content-index';
import { effectiveScriptStage, type ScriptThresholds } from '../learning/progression';
import { tokenPiece, type ReadingRecalls } from '../learning/script';
import type {
  Exercise,
  ExerciseType,
  GrammarPoint,
  KanaInfo,
  KanjiInfo,
  ScriptStage,
  Sentence,
  SentenceToken,
  Skill,
  StudyTask,
  VocabularyItem,
} from '../types';
import { normalizeSurface } from './normalize';
import { PARTICLES } from './check';

export const GAP = '＿＿';

export interface BuildContext {
  content: ContentIndex;
  /** Sentence ids used recently for this item (or overall), most recent first. */
  recentSentenceIds?: readonly string[];
  /** Vocab the learner already knows; used to prefer familiar contexts. */
  knownVocabIds?: Iterable<string>;
  /** successful_recalls of the item's 'reading' row; drives the script stage. */
  readingRecalls?: number;
  scriptThresholds?: Partial<ScriptThresholds> | null;
  /**
   * Reading recalls of every word (vocab id → count). When given, the rest of
   * each sentence is written kana first too (learning/script.ts): kanji only
   * for words this learner reads well. Without it sentences are shown as written.
   */
  wordRecalls?: ReadingRecalls;
  /** Force an exercise type when it is valid for the item and skill. */
  preferType?: ExerciseType;
}

const isPunct = (t: SentenceToken) => normalizeSurface(t.surface).length === 0;

/** How to write one token of context for this learner (kana first when the learner's recalls are known). */
export type TokenWriter = (t: SentenceToken) => string;

function contextWriter(ctx: Pick<BuildContext, 'wordRecalls' | 'scriptThresholds'>): TokenWriter {
  const recalls = ctx.wordRecalls;
  return recalls ? (t) => tokenPiece(t, recalls, ctx.scriptThresholds).text : (t) => t.surface;
}

/** A sentence for this learner; tokens in `range` (the tested item) are written by `target`. */
function writeSentence(s: Sentence, ctx: BuildContext, range: [number, number] | null = null, target: TokenWriter = (t) => t.surface): string {
  if (!ctx.wordRecalls && !range) return s.ja;
  const write = contextWriter(ctx);
  return s.tokens.map((t, i) => (range && i >= range[0] && i < range[1] ? target(t) : write(t))).join('');
}

/** Kana for the tested word until its kanji are introduced (kana and kana_kanji stages). */
const inKana = (stage: ScriptStage) => stage === 'kana' || stage === 'kana_kanji';

// ---------------------------------------------------------------------------
// Sentence selection
// ---------------------------------------------------------------------------

export interface SentenceFilter {
  (s: Sentence): boolean;
}

/**
 * Pick a sentence for an item. Prefers sentences not in recentSentenceIds;
 * if every candidate is recent, picks the least recently used. Among the
 * rest, prefers the highest share of other vocab the learner knows, then
 * fewer unknown words, then content order.
 */
export function selectSentence(itemId: string, ctx: BuildContext, filter?: SentenceFilter): Sentence | null {
  const candidates = sentencesForItem(ctx.content, itemId).filter((s) => !filter || filter(s));
  if (candidates.length === 0) return null;
  const recent = ctx.recentSentenceIds ?? [];
  const hasKnown = ctx.knownVocabIds !== undefined;
  const known = new Set(ctx.knownVocabIds ?? []);
  const scored = candidates.map((s, i) => {
    const recency = recent.indexOf(s.id); // -1 = not recent
    const others = s.vocabIds.filter((v) => v !== itemId);
    const knownCount = others.filter((v) => known.has(v)).length;
    const unknown = others.length - knownCount;
    const familiarity = others.length ? knownCount / others.length : 1;
    return { s, i, recency, unknown, familiarity };
  });
  const fresh = scored.filter((x) => x.recency === -1);
  if (fresh.length === 0) {
    return scored.sort((a, b) => b.recency - a.recency || a.i - b.i)[0]!.s;
  }
  if (hasKnown) fresh.sort((a, b) => b.familiarity - a.familiarity || a.unknown - b.unknown || a.i - b.i);
  return fresh[0]!.s;
}

/** Token indices that realise an item in a sentence (first contiguous run). */
export function targetTokenRange(sentence: Sentence, itemId: string, content: ContentIndex): [number, number] | null {
  const hit = (t: SentenceToken) => {
    if (t.vocabId === itemId) return true;
    if (t.grammarIds?.includes(itemId)) return true;
    if (itemId.startsWith('k:') && t.vocabId) return content.vocab.get(t.vocabId)?.kanji.includes(itemId) ?? false;
    return false;
  };
  const start = sentence.tokens.findIndex(hit);
  if (start === -1) return null;
  let end = start + 1;
  while (end < sentence.tokens.length && hit(sentence.tokens[end]!)) end++;
  return [start, end];
}

/** Sentence text with the target shown in kana when the script stage is 'kana'. */
export function renderForStage(sentence: Sentence, range: [number, number] | null, stage: ScriptStage): string {
  if (!range || stage !== 'kana') return sentence.ja;
  return sentence.tokens.map((t, i) => (i >= range[0] && i < range[1] ? (t.reading ?? t.surface) : t.surface)).join('');
}

export interface Cloze {
  ja: string;
  answers: string[];
  range: [number, number];
}

/** Replace the item's tokens with the gap marker. Answers: the gap surface and its reading. */
export function makeCloze(sentence: Sentence, itemId: string, content: ContentIndex, write: TokenWriter = (t) => t.surface): Cloze | null {
  let range = targetTokenRange(sentence, itemId, content);
  if (!range) return null;
  if (itemId.startsWith('g:')) {
    // For grammar, gap the pattern's particle when it has one (が in が好きです),
    // so the learner produces the grammatical piece, not the whole phrase.
    for (let i = range[0]; i < range[1]; i++) {
      const t = sentence.tokens[i]!;
      if (!t.vocabId && PARTICLES.has(t.surface)) {
        range = [i, i + 1];
        break;
      }
    }
  }
  const gapTokens = sentence.tokens.slice(range[0], range[1]);
  // Never gap the whole sentence: that is a translation, not a cloze.
  const contentTokens = sentence.tokens.filter((t) => !isPunct(t));
  if (gapTokens.filter((t) => !isPunct(t)).length >= contentTokens.length) return null;
  const surface = gapTokens.map((t) => t.surface).join('');
  const reading = gapTokens.map((t) => t.reading ?? t.surface).join('');
  const ja = [...sentence.tokens.slice(0, range[0]).map(write), GAP, ...sentence.tokens.slice(range[1]).map(write)].join('');
  const answers = [surface];
  if (reading !== surface) answers.push(reading);
  const vocab = gapTokens.length === 1 && gapTokens[0]!.vocabId ? content.vocab.get(gapTokens[0]!.vocabId) : undefined;
  if (vocab && vocab.written === surface) for (const alt of vocab.alternates ?? []) answers.push(alt);
  return { ja, answers: [...new Set(answers)], range };
}

// ---------------------------------------------------------------------------
// Answer variants for full-sentence production
// ---------------------------------------------------------------------------

const REQUEST = new Set(['ください', 'お願いします']);

/**
 * Valid alternative phrasings of a model sentence, by small safe rules:
 * - を may be dropped before ください／お願いします or a quantity (コーヒー二つください)
 * - Nください <-> Nお願いします (not after て-forms or the particle で)
 * - a leading 私は may be dropped
 * - が may be dropped before 好き, は before あります
 * Rule-based and conservative; it will miss some valid answers.
 */
export function answerVariants(sentence: Sentence, content?: ContentIndex): string[] {
  const base = sentence.tokens.filter((t) => !isPunct(t));
  const join = (ts: SentenceToken[]) => ts.map((t) => t.surface).join('');
  const isQuantity = (t?: SentenceToken) => !!t?.vocabId && content?.vocab.get(t.vocabId)?.pos === 'numeral';
  const step = (ts: SentenceToken[]): SentenceToken[][] => {
    const out: SentenceToken[][] = [];
    ts.forEach((t, i) => {
      const next = ts[i + 1];
      const prev = ts[i - 1];
      if (t.surface === 'を' && !t.vocabId && next && (REQUEST.has(next.surface) || isQuantity(next))) {
        out.push([...ts.slice(0, i), ...ts.slice(i + 1)]);
      }
      const plainNounBefore = !!prev && prev.surface !== 'で' && !/[てで]$/.test(prev.surface);
      if (REQUEST.has(t.surface) && plainNounBefore) {
        const swapped = { ...t, surface: t.surface === 'ください' ? 'お願いします' : 'ください' };
        out.push([...ts.slice(0, i), swapped, ...ts.slice(i + 1)]);
      }
      if (REQUEST.has(t.surface) && plainNounBefore && prev && prev.surface !== 'を' && !PARTICLES.has(prev.surface) && prev.vocabId && !isQuantity(prev)) {
        out.push([...ts.slice(0, i), { surface: 'を' }, ...ts.slice(i)]);
      }
      if (i === 0 && t.vocabId === 'v:watashi' && next?.surface === 'は' && ts.length > 2) out.push(ts.slice(2));
      if (t.surface === 'が' && !t.vocabId && next?.vocabId === 'v:suki') out.push([...ts.slice(0, i), ...ts.slice(i + 1)]);
      if (t.surface === 'は' && !t.vocabId && next?.surface === 'あります') out.push([...ts.slice(0, i), ...ts.slice(i + 1)]);
    });
    return out;
  };
  const seen = new Map<string, SentenceToken[]>([[join(base), base]]);
  let frontier = [base];
  for (let depth = 0; depth < 3 && seen.size < 24; depth++) {
    const nextFrontier: SentenceToken[][] = [];
    for (const ts of frontier) {
      for (const v of step(ts)) {
        const key = join(v);
        if (!seen.has(key) && seen.size < 24) {
          seen.set(key, v);
          nextFrontier.push(v);
        }
      }
    }
    frontier = nextFrontier;
  }
  const out = [sentence.ja];
  for (const k of seen.keys()) if (!out.some((x) => normalizeSurface(x) === normalizeSurface(k))) out.push(k);
  return out;
}

// ---------------------------------------------------------------------------
// Type selection
// ---------------------------------------------------------------------------

type Kind = 'vocab' | 'grammar' | 'kanji' | 'kana';

const VALID: Record<Kind, Partial<Record<Skill, ExerciseType[]>>> = {
  vocab: {
    reading: ['read_comprehend', 'kanji_reading'],
    listening: ['listen_comprehend'],
    recall: ['form_recall', 'meaning_recall'],
    written_production: ['cloze_produce', 'translate_en_ja', 'form_recall'],
    spoken_production: ['speak_response'],
    grammar_application: ['cloze_produce', 'translate_en_ja'],
    handwriting: ['kana_handwriting'],
  },
  grammar: {
    reading: ['read_comprehend'],
    listening: ['listen_comprehend'],
    recall: ['meaning_recall', 'cloze_produce'],
    written_production: ['translate_en_ja', 'cloze_produce'],
    spoken_production: ['speak_response'],
    grammar_application: ['cloze_produce', 'translate_en_ja'],
    handwriting: [],
  },
  kanji: {
    reading: ['kanji_reading'],
    listening: ['kanji_reading'],
    recall: ['meaning_recall', 'kanji_reading'],
    written_production: ['kanji_reading'],
    spoken_production: ['kanji_reading'],
    grammar_application: ['kanji_reading'],
    handwriting: ['kanji_reading'],
  },
  kana: {
    reading: ['meaning_recall'],
    listening: ['listen_comprehend'],
    recall: ['meaning_recall'],
    written_production: ['kana_handwriting'],
    spoken_production: ['kana_handwriting'],
    grammar_application: ['kana_handwriting'],
    handwriting: ['kana_handwriting'],
  },
};

/** Default exercise type for a task. */
export function chooseExerciseType(task: StudyTask, ctx: BuildContext): ExerciseType | null {
  const found = lookupItem(ctx.content, task.itemId);
  if (!found) return null;
  const options = VALID[found.kind][task.skill] ?? [];
  if (options.length === 0) return null;
  if (ctx.preferType && options.includes(ctx.preferType)) return ctx.preferType;
  if (found.kind === 'vocab') {
    const v = found.item;
    if (task.skill === 'recall') {
      // New items and comprehension-only items: meaning first. Active items: produce the form.
      return task.reason === 'new' || v.intent !== 'active' ? 'meaning_recall' : 'form_recall';
    }
    if (task.skill === 'reading') {
      const stage = effectiveScriptStage(v, ctx.readingRecalls ?? 0, ctx.scriptThresholds);
      return v.kanji.length > 0 && (stage === 'furigana' || stage === 'kanji') ? 'kanji_reading' : 'read_comprehend';
    }
    if (task.skill === 'written_production') return v.pos === 'expression' ? 'translate_en_ja' : 'cloze_produce';
  }
  if (found.kind === 'grammar' && task.skill === 'recall') return 'cloze_produce';
  return options[0]!;
}

// ---------------------------------------------------------------------------
// Builders
// ---------------------------------------------------------------------------

const exerciseId = (type: ExerciseType, itemId: string, skill: Skill, sentence: Sentence | null) =>
  `${type}:${itemId}:${skill}:${sentence?.id ?? ''}`;

function base(task: StudyTask, type: ExerciseType, sentence: Sentence | null, rest: Omit<Exercise, 'id' | 'type' | 'itemId' | 'skill' | 'sentence'>): Exercise {
  return { id: exerciseId(type, task.itemId, task.skill, sentence), type, itemId: task.itemId, skill: task.skill, sentence, ...rest };
}

const meaningHint = (v: VocabularyItem) => v.meanings.slice(0, 2).join('; ');

function buildVocab(task: StudyTask, v: VocabularyItem, type: ExerciseType, ctx: BuildContext): Exercise | null {
  const stage = effectiveScriptStage(v, ctx.readingRecalls ?? 0, ctx.scriptThresholds);
  const shown = inKana(stage) ? v.reading : v.written;
  const content = ctx.content;
  switch (type) {
    case 'meaning_recall': {
      const s = selectSentence(v.id, ctx);
      return base(task, type, s, {
        instruction: 'What does this mean?',
        prompt: { ja: shown },
        answers: [...v.meanings],
        grading: 'auto_then_self',
        scriptStage: stage,
        ...(v.notes ? { hint: v.notes } : {}),
      });
    }
    case 'form_recall': {
      const s = selectSentence(v.id, ctx);
      return base(task, type, s, {
        instruction: 'How do you say this in Japanese?',
        prompt: { en: meaningHint(v) },
        answers: [...new Set([v.written, v.reading, ...(v.alternates ?? [])])],
        grading: 'auto_then_self',
        scriptStage: stage,
        ...(v.sayWhen ? { hint: `You'd say it: ${v.sayWhen}` } : {}),
      });
    }
    case 'cloze_produce': {
      const s = selectSentence(v.id, ctx, (x) => makeCloze(x, v.id, content) !== null);
      if (!s) return buildVocab(task, v, 'form_recall', ctx);
      const cloze = makeCloze(s, v.id, content, contextWriter(ctx))!;
      return base(task, type, s, {
        instruction: 'Fill in the gap.',
        prompt: { ja: cloze.ja, en: s.en },
        answers: cloze.answers,
        grading: 'auto_then_self',
        scriptStage: stage,
        hint: meaningHint(v),
      });
    }
    case 'translate_en_ja':
    case 'speak_response': {
      const s = selectSentence(v.id, ctx);
      if (!s) return buildVocab(task, v, 'form_recall', ctx);
      return base(task, type, s, {
        instruction: type === 'speak_response' ? 'Say this aloud in Japanese.' : 'Write this in Japanese.',
        prompt: { en: s.en },
        answers: answerVariants(s, content),
        grading: 'auto_then_self',
        scriptStage: stage,
        hint: `Use: ${meaningHint(v)}`,
      });
    }
    case 'read_comprehend': {
      const s = selectSentence(v.id, ctx);
      const range = s ? targetTokenRange(s, v.id, content) : null;
      return base(task, type, s, {
        instruction: 'Read it. What does it mean? Then check.',
        prompt: { ja: s ? writeSentence(s, ctx, range, (t) => (inKana(stage) ? t.reading ?? t.surface : t.surface)) : shown },
        answers: [],
        grading: 'self',
        scriptStage: stage,
      });
    }
    case 'listen_comprehend': {
      const s = selectSentence(v.id, ctx);
      return base(task, type, s, {
        instruction: 'Listen. What did you hear, and what does it mean? Then check.',
        prompt: { audioText: s ? s.ja : v.written },
        answers: [],
        grading: 'self',
        scriptStage: stage,
      });
    }
    case 'kanji_reading': {
      const exact = (x: Sentence) => x.tokens.some((t) => t.vocabId === v.id && t.surface === v.written);
      const s = selectSentence(v.id, ctx, exact) ?? selectSentence(v.id, ctx, (x) => targetTokenRange(x, v.id, content) !== null);
      const range = s ? targetTokenRange(s, v.id, content) : null;
      const tok = s && range ? s.tokens[range[0]] : undefined;
      const surface = tok?.surface ?? v.written;
      const reading = tok?.reading ?? v.reading;
      return base(task, type, s, {
        instruction: `How do you read 「${surface}」?`,
        prompt: { ja: s ? writeSentence(s, ctx, range) : v.written, ...(s ? { en: s.en } : {}) },
        answers: [...new Set([reading, ...(surface === v.written ? [v.reading] : [])])],
        grading: 'auto',
        scriptStage: 'kanji',
      });
    }
    case 'kana_handwriting': {
      return base(task, type, null, {
        instruction: `Write "${toRomaji(v.reading)}" (${meaningHint(v)}) in kana by hand, then compare.`,
        prompt: { romaji: toRomaji(v.reading), en: meaningHint(v) },
        answers: [v.reading],
        grading: 'self',
        scriptStage: 'kana',
      });
    }
    default:
      return null;
  }
}

function buildGrammar(task: StudyTask, g: GrammarPoint, type: ExerciseType, ctx: BuildContext): Exercise | null {
  const content = ctx.content;
  const stage: ScriptStage = 'furigana';
  switch (type) {
    case 'cloze_produce': {
      const s = selectSentence(g.id, ctx, (x) => makeCloze(x, g.id, content) !== null);
      if (!s) return buildGrammar(task, g, 'translate_en_ja', ctx);
      const cloze = makeCloze(s, g.id, content, contextWriter(ctx))!;
      return base(task, type, s, {
        instruction: 'Fill in the gap.',
        prompt: { ja: cloze.ja, en: s.en },
        answers: cloze.answers,
        grading: 'auto_then_self',
        scriptStage: stage,
        hint: `${g.pattern}: ${g.title}`,
      });
    }
    case 'translate_en_ja':
    case 'speak_response': {
      const s = selectSentence(g.id, ctx);
      if (!s) return null;
      return base(task, type, s, {
        instruction: type === 'speak_response' ? 'Say this aloud in Japanese.' : 'Write this in Japanese.',
        prompt: { en: s.en },
        answers: answerVariants(s, content),
        grading: 'auto_then_self',
        scriptStage: stage,
        hint: `Pattern: ${g.pattern}`,
      });
    }
    case 'meaning_recall': {
      const s = selectSentence(g.id, ctx);
      return base(task, type, s, {
        instruction: 'What does this pattern express?',
        prompt: { ja: g.pattern },
        answers: [g.title],
        grading: 'self',
        scriptStage: stage,
      });
    }
    case 'read_comprehend':
    case 'listen_comprehend': {
      const s = selectSentence(g.id, ctx);
      if (!s) return null;
      return base(task, type, s, {
        instruction: type === 'read_comprehend' ? 'Read it. What does it mean? Then check.' : 'Listen. What does it mean? Then check.',
        prompt: type === 'read_comprehend' ? { ja: writeSentence(s, ctx) } : { audioText: s.ja },
        answers: [],
        grading: 'self',
        scriptStage: stage,
        hint: g.title,
      });
    }
    default:
      return null;
  }
}

function buildKanji(task: StudyTask, k: KanjiInfo, type: ExerciseType, ctx: BuildContext): Exercise | null {
  if (type === 'meaning_recall') {
    return base(task, type, null, {
      instruction: 'What does this kanji mean?',
      prompt: { ja: k.char },
      answers: [...k.meanings],
      grading: 'auto_then_self',
      scriptStage: 'kanji',
    });
  }
  // Kanji are read through words: pick a word with this kanji (known words
  // first, then the shortest), then a sentence that uses that word.
  const known = new Set(ctx.knownVocabIds ?? []);
  const words = ctx.content.bundle.vocabulary
    .filter((v) => v.kanji.includes(k.id))
    .map((v, i) => ({ v, i }))
    .sort((a, b) => Number(known.has(b.v.id)) - Number(known.has(a.v.id)) || a.v.written.length - b.v.written.length || a.i - b.i);
  const vocab = words[0]?.v;
  if (!vocab) return null;
  const exact = (x: Sentence) => x.tokens.some((t) => t.vocabId === vocab.id && t.surface === vocab.written);
  const s = selectSentence(vocab.id, ctx, exact);
  const tokIdx = s ? s.tokens.findIndex((t) => t.vocabId === vocab.id && t.surface === vocab.written) : -1;
  const tok = s && tokIdx >= 0 ? s.tokens[tokIdx] : undefined;
  const surface = tok?.surface ?? vocab.written;
  const reading = tok?.reading ?? vocab.reading;
  return base(task, 'kanji_reading', s, {
    instruction: `How do you read 「${surface}」?`,
    prompt: { ja: s ? writeSentence(s, ctx, tokIdx >= 0 ? [tokIdx, tokIdx + 1] : null) : vocab.written, ...(s ? { en: s.en } : {}) },
    answers: [...new Set([reading, ...(surface === vocab.written ? [vocab.reading] : [])])],
    grading: 'auto',
    scriptStage: 'kanji',
    hint: `${k.char}: ${k.meanings.join(', ')}`,
  });
}

function buildKana(task: StudyTask, k: KanaInfo, type: ExerciseType): Exercise | null {
  switch (type) {
    case 'kana_handwriting':
      return base(task, type, null, {
        instruction: `Write the ${k.script} for "${k.romaji}" by hand, then compare.`,
        prompt: { romaji: k.romaji },
        answers: [k.char],
        grading: 'self',
        scriptStage: 'kana',
        ...(k.confusables?.length ? { hint: `Don't mix it up with ${k.confusables.join(' / ')}.` } : {}),
      });
    case 'meaning_recall':
      return base(task, type, null, {
        instruction: 'Type the romaji for this kana.',
        prompt: { ja: k.char },
        answers: [k.romaji],
        grading: 'auto',
        scriptStage: 'kana',
      });
    case 'listen_comprehend':
      return base(task, type, null, {
        instruction: 'Listen and type the kana you hear.',
        prompt: { audioText: k.char },
        answers: [k.char],
        grading: 'auto_then_self',
        scriptStage: 'kana',
      });
    default:
      return null;
  }
}

/**
 * Build the exercise for a task. Returns null when the item id is unknown or
 * no exercise exists for that (item kind, skill), e.g. handwriting a grammar point.
 */
export function buildExercise(task: StudyTask, ctx: BuildContext): Exercise | null {
  const found = lookupItem(ctx.content, task.itemId);
  if (!found) return null;
  const type = chooseExerciseType(task, ctx);
  if (!type) return null;
  switch (found.kind) {
    case 'vocab':
      return buildVocab(task, found.item, type, ctx);
    case 'grammar':
      return buildGrammar(task, found.item, type, ctx);
    case 'kanji':
      return buildKanji(task, found.item, type, ctx);
    case 'kana':
      return buildKana(task, found.item, type);
  }
}
