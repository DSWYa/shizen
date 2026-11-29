/**
 * Pure content indexing and validation. No JSON imports here, so this module
 * can be imported anywhere (including the frontend barrel) without
 * `resolveJsonModule`. The bundled content instance lives in `./content.ts`.
 */
import { isKana, isKanji } from 'wanakana';
import {
  SKILLS,
  type GrammarPoint,
  type KanaInfo,
  type KanjiInfo,
  type Milestone,
  type Register,
  type Scenario,
  type Sentence,
  type VocabularyItem,
} from './types';

export interface ContentBundle {
  kana: KanaInfo[];
  kanji: KanjiInfo[];
  vocabulary: VocabularyItem[];
  grammar: GrammarPoint[];
  sentences: Sentence[];
  milestones: Milestone[];
  scenarios: Scenario[];
}

export type ContentKind = 'vocab' | 'grammar' | 'kanji' | 'kana' | 'sentence' | 'scenario' | 'milestone' | 'lesson';

export type ContentItem =
  | { kind: 'vocab'; item: VocabularyItem }
  | { kind: 'grammar'; item: GrammarPoint }
  | { kind: 'kanji'; item: KanjiInfo }
  | { kind: 'kana'; item: KanaInfo };

export interface ContentIndex {
  readonly bundle: ContentBundle;
  readonly vocab: ReadonlyMap<string, VocabularyItem>;
  readonly grammar: ReadonlyMap<string, GrammarPoint>;
  readonly kanji: ReadonlyMap<string, KanjiInfo>;
  readonly kanjiByChar: ReadonlyMap<string, KanjiInfo>;
  readonly kana: ReadonlyMap<string, KanaInfo>;
  readonly sentences: ReadonlyMap<string, Sentence>;
  readonly milestones: ReadonlyMap<string, Milestone>;
  readonly scenarios: ReadonlyMap<string, Scenario>;
  /** Milestones sorted by `order`. */
  readonly milestonesInOrder: readonly Milestone[];
  /**
   * Sentences that practise an item: vocab and grammar ids map to sentences
   * listing them; kanji ids map to sentences containing a vocab word written
   * with that kanji.
   */
  readonly sentencesByItem: ReadonlyMap<string, readonly Sentence[]>;
  /** Written form, reading and alternates of every vocab item -> vocab ids. */
  readonly vocabByForm: ReadonlyMap<string, readonly string[]>;
}

/** Iteration mark 々 is not a kanji for our purposes (wanakana counts it). */
export const isKanjiChar = (c: string): boolean => c !== '々' && isKanji(c);

export const kanjiCharsIn = (text: string): string[] => [...new Set([...text].filter(isKanjiChar))];

const ID_PREFIX: Record<string, ContentKind> = {
  'v:': 'vocab',
  'g:': 'grammar',
  'k:': 'kanji',
  'kana:': 'kana',
  's:': 'sentence',
  'sc:': 'scenario',
  'm:': 'milestone',
  'l:': 'lesson',
};

/** Content kind from an id's prefix, or null for user/uuid ids. */
export function kindOfId(id: string): ContentKind | null {
  // Longest prefix first: "sc:" and "s:" both start with "s".
  const prefixes = Object.keys(ID_PREFIX).sort((a, b) => b.length - a.length);
  for (const p of prefixes) if (id.startsWith(p)) return ID_PREFIX[p] ?? null;
  return null;
}

function byId<T extends { id: string }>(items: readonly T[]): Map<string, T> {
  const m = new Map<string, T>();
  for (const it of items) if (!m.has(it.id)) m.set(it.id, it);
  return m;
}

function pushMulti<K, V>(m: Map<K, V[]>, k: K, v: V) {
  const arr = m.get(k);
  if (arr) {
    if (!arr.includes(v)) arr.push(v);
  } else m.set(k, [v]);
}

export function buildContentIndex(bundle: ContentBundle): ContentIndex {
  const vocab = byId(bundle.vocabulary);
  const kanji = byId(bundle.kanji);
  const sentencesByItem = new Map<string, Sentence[]>();
  for (const s of bundle.sentences) {
    for (const id of s.vocabIds) {
      pushMulti(sentencesByItem, id, s);
      for (const k of vocab.get(id)?.kanji ?? []) pushMulti(sentencesByItem, k, s);
    }
    for (const id of s.grammarIds) pushMulti(sentencesByItem, id, s);
  }
  const vocabByForm = new Map<string, string[]>();
  for (const v of bundle.vocabulary) {
    for (const form of [v.written, v.reading, ...(v.alternates ?? [])]) pushMulti(vocabByForm, form, v.id);
  }
  return {
    bundle,
    vocab,
    grammar: byId(bundle.grammar),
    kanji,
    kanjiByChar: new Map(bundle.kanji.map((k) => [k.char, k])),
    kana: byId(bundle.kana),
    sentences: byId(bundle.sentences),
    milestones: byId(bundle.milestones),
    scenarios: byId(bundle.scenarios),
    milestonesInOrder: [...bundle.milestones].sort((a, b) => a.order - b.order),
    sentencesByItem,
    vocabByForm,
  };
}

/** Look up any learnable item (vocab, grammar, kanji, kana) by id. */
export function lookupItem(index: ContentIndex, id: string): ContentItem | null {
  switch (kindOfId(id)) {
    case 'vocab': {
      const item = index.vocab.get(id);
      return item ? { kind: 'vocab', item } : null;
    }
    case 'grammar': {
      const item = index.grammar.get(id);
      return item ? { kind: 'grammar', item } : null;
    }
    case 'kanji': {
      const item = index.kanji.get(id);
      return item ? { kind: 'kanji', item } : null;
    }
    case 'kana': {
      const item = index.kana.get(id);
      return item ? { kind: 'kana', item } : null;
    }
    default:
      return null;
  }
}

export const vocabForMilestone = (index: ContentIndex, milestoneId: string): VocabularyItem[] =>
  index.bundle.vocabulary.filter((v) => v.milestones.includes(milestoneId));

export const grammarForMilestone = (index: ContentIndex, milestoneId: string): GrammarPoint[] => {
  const m = index.milestones.get(milestoneId);
  // Preserve the milestone's authored learning order.
  if (m) return m.grammarIds.map((id) => index.grammar.get(id)).filter((g): g is GrammarPoint => !!g);
  return index.bundle.grammar.filter((g) => g.milestones.includes(milestoneId));
};

export const scenariosForMilestone = (index: ContentIndex, milestoneId: string): Scenario[] =>
  index.bundle.scenarios.filter((s) => s.milestones.includes(milestoneId));

export const vocabForTopic = (index: ContentIndex, topic: string): VocabularyItem[] =>
  index.bundle.vocabulary.filter((v) => v.topics.includes(topic));

export const sentencesForItem = (index: ContentIndex, itemId: string): readonly Sentence[] =>
  index.sentencesByItem.get(itemId) ?? [];

/** All distinct topics used by vocabulary, sorted. */
export const allTopics = (index: ContentIndex): string[] =>
  [...new Set(index.bundle.vocabulary.flatMap((v) => v.topics))].sort();

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export interface ContentIssue {
  level: 'error' | 'warning';
  code: string;
  id: string;
  message: string;
}

export const REGISTERS: readonly Register[] = [
  'neutral', 'casual', 'polite', 'honorific', 'humble', 'rough', 'archaic', 'stylized', 'anime', 'service', 'written',
];

/** Kana check that also tolerates the long-vowel mark and small ヶ/ヵ. */
const isKanaReading = (s: string): boolean => s.length > 0 && isKana(s);

/**
 * Validate a content bundle. Returns every problem found (empty = valid).
 * Errors break the app or the data contract; warnings are quality issues.
 */
export function validateContent(bundle: ContentBundle): ContentIssue[] {
  const issues: ContentIssue[] = [];
  const err = (code: string, id: string, message: string) => issues.push({ level: 'error', code, id, message });
  const warn = (code: string, id: string, message: string) => issues.push({ level: 'warning', code, id, message });

  // ---- ids: unique, correctly prefixed ----
  const allIds = new Set<string>();
  const collections: [ContentKind, { id: string }[]][] = [
    ['kana', bundle.kana], ['kanji', bundle.kanji], ['vocab', bundle.vocabulary], ['grammar', bundle.grammar],
    ['sentence', bundle.sentences], ['milestone', bundle.milestones], ['scenario', bundle.scenarios],
  ];
  for (const [kind, items] of collections) {
    for (const it of items) {
      if (allIds.has(it.id)) err('duplicate-id', it.id, `Duplicate id ${it.id}`);
      allIds.add(it.id);
      if (kindOfId(it.id) !== kind) err('bad-id-prefix', it.id, `Id ${it.id} does not have the ${kind} prefix`);
    }
  }

  const vocab = byId(bundle.vocabulary);
  const grammar = byId(bundle.grammar);
  const kanji = byId(bundle.kanji);
  const kana = byId(bundle.kana);
  const milestones = byId(bundle.milestones);
  const scenarios = byId(bundle.scenarios);
  const learnable = (id: string) => vocab.has(id) || grammar.has(id) || kanji.has(id) || kana.has(id);
  const checkRegisters = (id: string, regs: readonly string[]) => {
    if (regs.length === 0) err('missing-register', id, 'At least one register label is required');
    for (const r of regs) if (!REGISTERS.includes(r as Register)) err('bad-register', id, `Unknown register "${r}"`);
  };

  // ---- kana ----
  for (const k of bundle.kana) {
    if (!isKanaReading(k.char)) err('kana-not-kana', k.id, `kana char "${k.char}" is not kana`);
    if (k.id !== `kana:${k.char}`) err('kana-id-mismatch', k.id, `id should be kana:${k.char}`);
    if (!/^[a-z]+$/.test(k.romaji)) err('kana-romaji', k.id, `romaji "${k.romaji}" must be lowercase a-z`);
    for (const c of k.confusables ?? []) {
      if (!kana.has(`kana:${c}`)) err('kana-confusable-missing', k.id, `confusable ${c} is not in the kana set`);
    }
  }

  // ---- kanji ----
  const usedKanji = new Set(bundle.vocabulary.flatMap((v) => v.kanji));
  for (const k of bundle.kanji) {
    if (k.id !== `k:${k.char}`) err('kanji-id-mismatch', k.id, `id should be k:${k.char}`);
    if (!isKanjiChar(k.char)) err('kanji-not-kanji', k.id, `"${k.char}" is not a kanji`);
    if (k.meanings.length === 0) err('kanji-no-meaning', k.id, 'kanji needs at least one meaning');
    for (const r of [...k.onyomi, ...k.kunyomi]) {
      if (!isKanaReading(r.replace(/[.-]/g, ''))) err('kanji-reading-not-kana', k.id, `reading "${r}" is not kana`);
    }
    if (!usedKanji.has(k.id)) warn('kanji-unused', k.id, 'kanji is not used by any vocabulary item');
  }

  // ---- vocabulary ----
  for (const v of bundle.vocabulary) {
    if (!v.written) err('vocab-no-written', v.id, 'written form is empty');
    if (!isKanaReading(v.reading)) err('vocab-reading-not-kana', v.id, `reading "${v.reading}" is not kana`);
    if (v.meanings.length === 0) err('vocab-no-meaning', v.id, 'at least one meaning is required');
    if (v.milestones.length === 0) warn('vocab-no-milestone', v.id, 'vocab is not assigned to a milestone');
    for (const m of v.milestones) {
      const ms = milestones.get(m);
      if (!ms) err('vocab-milestone-missing', v.id, `milestone ${m} does not exist`);
      else if (!ms.vocabIds.includes(v.id)) err('milestone-vocab-mismatch', v.id, `${m}.vocabIds does not list ${v.id}`);
    }
    if (!['active', 'passive', 'recognition'].includes(v.intent)) err('vocab-intent', v.id, `bad intent ${v.intent}`);
    checkRegisters(v.id, v.registers);
    for (const [k, val] of Object.entries(v.priority)) {
      if (typeof val !== 'number' || val < 0 || val > 1) err('vocab-priority-range', v.id, `priority.${k} must be in [0,1]`);
    }
    const expected = kanjiCharsIn(v.written).map((c) => `k:${c}`);
    const actual = v.kanji;
    if (expected.length !== actual.length || expected.some((k) => !actual.includes(k))) {
      err('vocab-kanji-mismatch', v.id, `kanji ids [${actual.join(',')}] do not match the kanji in "${v.written}" [${expected.join(',')}]`);
    }
    for (const k of actual) if (!kanji.has(k)) err('vocab-kanji-missing', v.id, `kanji ${k} is not in kanji.json`);
  }

  // ---- grammar ----
  for (const g of bundle.grammar) {
    for (const m of g.milestones) {
      const ms = milestones.get(m);
      if (!ms) err('grammar-milestone-missing', g.id, `milestone ${m} does not exist`);
      else if (!ms.grammarIds.includes(g.id)) err('milestone-grammar-mismatch', g.id, `${m}.grammarIds does not list ${g.id}`);
    }
    for (const p of g.prerequisites) {
      if (!grammar.has(p)) err('grammar-prereq-missing', g.id, `prerequisite ${p} does not exist`);
      if (p === g.id) err('grammar-prereq-self', g.id, 'grammar point lists itself as a prerequisite');
    }
    checkRegisters(g.id, g.registers);
    for (const variant of g.variants ?? []) checkRegisters(g.id, variant.register);
  }
  // prerequisite cycles
  const visiting = new Set<string>();
  const done = new Set<string>();
  const visit = (id: string): boolean => {
    if (done.has(id)) return false;
    if (visiting.has(id)) return true;
    visiting.add(id);
    const cyc = (grammar.get(id)?.prerequisites ?? []).some(visit);
    visiting.delete(id);
    done.add(id);
    return cyc;
  };
  for (const g of bundle.grammar) if (visit(g.id)) err('grammar-prereq-cycle', g.id, 'prerequisite cycle');

  // ---- sentences ----
  for (const s of bundle.sentences) {
    checkRegisters(s.id, s.registers);
    if (!['authentic', 'human', 'generated'].includes(s.provenance)) err('sentence-provenance', s.id, `bad provenance ${s.provenance}`);
    if (s.provenance === 'authentic' && !s.sourceRef) err('sentence-authentic-no-source', s.id, 'authentic sentences require sourceRef');
    if (s.tokens.length === 0) err('sentence-no-tokens', s.id, 'sentence has no tokens');
    const joined = s.tokens.map((t) => t.surface).join('');
    if (joined !== s.ja) err('sentence-token-join', s.id, `tokens join to "${joined}", not "${s.ja}"`);
    for (const t of s.tokens) {
      if (t.vocabId !== undefined) {
        if (!vocab.has(t.vocabId)) err('token-vocab-missing', s.id, `token "${t.surface}" links missing vocab ${t.vocabId}`);
        if (!s.vocabIds.includes(t.vocabId)) err('token-vocab-not-listed', s.id, `token vocab ${t.vocabId} missing from vocabIds`);
      }
      for (const g of t.grammarIds ?? []) {
        if (!grammar.has(g)) err('token-grammar-missing', s.id, `token "${t.surface}" links missing grammar ${g}`);
        if (!s.grammarIds.includes(g)) err('token-grammar-not-listed', s.id, `token grammar ${g} missing from grammarIds`);
      }
      if (t.reading !== undefined && !isKanaReading(t.reading)) err('token-reading-not-kana', s.id, `reading "${t.reading}" is not kana`);
      if (t.reading === undefined && [...t.surface].some(isKanjiChar)) err('token-reading-missing', s.id, `token "${t.surface}" has kanji but no reading`);
    }
    for (const id of s.vocabIds) {
      if (!vocab.has(id)) err('sentence-vocab-missing', s.id, `vocab ${id} does not exist`);
      if (!s.tokens.some((t) => t.vocabId === id)) warn('sentence-vocab-no-token', s.id, `vocab ${id} is listed but no token links it`);
    }
    for (const id of s.grammarIds) if (!grammar.has(id)) err('sentence-grammar-missing', s.id, `grammar ${id} does not exist`);
  }

  // ---- milestones ----
  const orders = new Set<number>();
  for (const m of bundle.milestones) {
    if (orders.has(m.order)) err('milestone-order-duplicate', m.id, `order ${m.order} is used twice`);
    orders.add(m.order);
    for (const id of m.vocabIds) {
      const v = vocab.get(id);
      if (!v) err('milestone-vocab-missing', m.id, `vocab ${id} does not exist`);
      else if (!v.milestones.includes(m.id)) err('milestone-vocab-mismatch', m.id, `${id}.milestones does not list ${m.id}`);
    }
    for (const id of m.grammarIds) {
      const g = grammar.get(id);
      if (!g) err('milestone-grammar-missing', m.id, `grammar ${id} does not exist`);
      else if (!g.milestones.includes(m.id)) err('milestone-grammar-mismatch', m.id, `${id}.milestones does not list ${m.id}`);
    }
    for (const id of m.scenarioIds) {
      const sc = scenarios.get(id);
      if (!sc) err('milestone-scenario-missing', m.id, `scenario ${id} does not exist`);
      else if (!sc.milestones.includes(m.id)) err('milestone-scenario-mismatch', m.id, `${id}.milestones does not list ${m.id}`);
    }
    const cdIds = new Set<string>();
    for (const c of m.canDos) {
      if (!c.id.startsWith(`${m.id}/`)) err('cando-id', c.id, `can-do id should start with ${m.id}/`);
      if (cdIds.has(c.id) || allIds.has(c.id)) err('duplicate-id', c.id, `Duplicate can-do id ${c.id}`);
      cdIds.add(c.id);
      for (const ev of c.evidence) {
        if (!learnable(ev.itemId)) err('cando-evidence-missing', c.id, `evidence item ${ev.itemId} does not exist`);
        if (!SKILLS.includes(ev.skill)) err('cando-evidence-skill', c.id, `unknown skill ${ev.skill}`);
      }
      if (c.evidence.length === 0) warn('cando-unmeasured', c.id, 'can-do has no evidence yet (not measurable)');
    }
  }

  // ---- scenarios ----
  for (const sc of bundle.scenarios) {
    for (const m of sc.milestones) if (!milestones.has(m)) err('scenario-milestone-missing', sc.id, `milestone ${m} does not exist`);
    for (const [i, t] of sc.turns.entries()) {
      if (t.speaker === 'partner' && !t.ja) err('scenario-partner-no-ja', sc.id, `turn ${i}: partner turns need ja`);
      if (t.speaker === 'learner' && !(t.accepted && t.accepted.length > 0)) err('scenario-learner-no-accepted', sc.id, `turn ${i}: learner turns need accepted answers`);
      for (const a of t.accepted ?? []) checkRegisters(`${sc.id}#${i}`, a.registers);
    }
  }

  return issues;
}

/**
 * Items with fewer than `min` example sentences. Reviews must be able to vary
 * context, so active vocab and all grammar should have several.
 */
export function sentenceCoverageGaps(index: ContentIndex, min = 2, milestoneIds?: readonly string[]): string[] {
  const inScope = (ms: readonly string[]) => !milestoneIds || ms.some((m) => milestoneIds.includes(m));
  const gaps: string[] = [];
  for (const v of index.bundle.vocabulary) {
    if (!inScope(v.milestones)) continue;
    const need = v.intent === 'active' ? min : 1;
    if (sentencesForItem(index, v.id).length < need) gaps.push(v.id);
  }
  for (const g of index.bundle.grammar) {
    if (!inScope(g.milestones)) continue;
    if (sentencesForItem(index, g.id).length < min) gaps.push(g.id);
  }
  return gaps;
}
