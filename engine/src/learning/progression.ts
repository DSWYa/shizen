/**
 * Progression: script stages, choosing new items, milestone can-do evidence.
 */
import type { ContentIndex } from '../content-index';
import type {
  CanDo,
  Milestone,
  PriorityWeights,
  ReviewScheduleRow,
  ScriptStage,
  Skill,
  UsageIntent,
  UserVocabularyRow,
  VocabularyItem,
} from '../types';
import { priorityScore } from './priority';

// ---------------------------------------------------------------------------
// Script stages
// ---------------------------------------------------------------------------

export interface ScriptThresholds {
  /** Successful reading recalls needed to show kana + kanji. */
  kanaKanji: number;
  /** ... to show kanji with furigana. */
  furigana: number;
  /** ... to show kanji with no furigana. */
  kanji: number;
}

export const DEFAULT_SCRIPT_THRESHOLDS: Readonly<ScriptThresholds> = Object.freeze({ kanaKanji: 3, furigana: 5, kanji: 8 });

/**
 * Script stage from successful independent reading recalls:
 * 0-2 kana, 3-4 kana_kanji, 5-7 furigana, 8+ kanji (with default thresholds).
 * Invalid (non-increasing) thresholds fall back to the defaults.
 */
export function scriptStage(successfulRecalls: number, thresholds?: Partial<ScriptThresholds> | null): ScriptStage {
  let t = { ...DEFAULT_SCRIPT_THRESHOLDS, ...(thresholds ?? {}) };
  if (!(t.kanaKanji >= 0 && t.kanaKanji <= t.furigana && t.furigana <= t.kanji)) t = { ...DEFAULT_SCRIPT_THRESHOLDS };
  const n = Number.isFinite(successfulRecalls) ? successfulRecalls : 0;
  if (n >= t.kanji) return 'kanji';
  if (n >= t.furigana) return 'furigana';
  if (n >= t.kanaKanji) return 'kana_kanji';
  return 'kana';
}

/** Words with no kanji are always shown as written, whatever the stage. */
export function effectiveScriptStage(item: VocabularyItem, successfulRecalls: number, thresholds?: Partial<ScriptThresholds> | null): ScriptStage {
  if (item.kanji.length === 0) return 'kanji';
  return scriptStage(successfulRecalls, thresholds);
}

// ---------------------------------------------------------------------------
// Choosing new items
// ---------------------------------------------------------------------------

/** Selection multiplier by intent: production items first, recognition-only later. */
export const INTENT_FACTOR: Readonly<Record<UsageIntent, number>> = Object.freeze({ active: 1, passive: 0.85, recognition: 0.6 });

export interface SelectNewItemsInput {
  content: ContentIndex;
  activeMilestoneId: string;
  schedule: readonly ReviewScheduleRow[];
  userVocabulary?: readonly UserVocabularyRow[];
  interests?: readonly string[];
  weights?: Partial<PriorityWeights> | null;
  /** How many items to introduce, clamped to 1-3 (default 3). */
  count?: number;
  /** Allow one grammar point in the selection (default true). Never more than one. */
  includeGrammar?: boolean;
  /**
   * Teaching window: only the next N not-yet-introduced vocab items, in the
   * milestone's authored teaching order, compete on priority. Keeps the
   * curriculum's sequence (はじめまして before 好き) while letting frequency,
   * usefulness and interests reorder locally. Default max(4, 2 * count).
   * Items the learner has met in their own media also compete, whatever their
   * position, but at most one of those per selection. Pass Infinity to rank the
   * whole milestone.
   */
  window?: number;
  /**
   * vocab id -> times heard in the learner's imported media, counted from the
   * linked transcript lines. Merged with UserVocabularyRow.media_encounters
   * (the larger wins).
   */
  mediaEncounters?: ReadonlyMap<string, number>;
}

/** Ids the learner has already met (any live review row, or a non-unseen vocab status). */
export function introducedItemIds(schedule: readonly ReviewScheduleRow[], userVocabulary: readonly UserVocabularyRow[] = []): Set<string> {
  const ids = new Set<string>();
  for (const r of schedule) if (!r.deleted_at) ids.add(r.item_id);
  for (const u of userVocabulary) if (!u.deleted_at && u.status !== 'unseen') ids.add(u.item_id);
  return ids;
}

/** Grammar prerequisites satisfied when every prerequisite has been introduced. */
export function prerequisitesMet(content: ContentIndex, grammarId: string, introduced: ReadonlySet<string>): boolean {
  const g = content.grammar.get(grammarId);
  if (!g) return false;
  return g.prerequisites.every((p) => introduced.has(p));
}

/**
 * Choose 1-3 new items for the active milestone.
 *
 * - Skips anything already introduced, and vocab the learner marked ignored.
 * - Grammar: at most one point per selection (the brief: "one grammar point at
 *   most"), the first in the milestone's authored order whose prerequisites
 *   are all introduced.
 * - Vocab: ranked by the priority heuristic times an intent factor.
 *
 * Returns ids in teaching order: vocab first, then the grammar point, so the
 * pattern can be shown with words the learner has just met. Returns [] when
 * the milestone has nothing left to introduce.
 */
export function selectNewItems(input: SelectNewItemsInput): string[] {
  const { content, activeMilestoneId } = input;
  const milestone = content.milestones.get(activeMilestoneId);
  if (!milestone) return [];
  const count = Math.min(3, Math.max(1, Math.round(input.count ?? 3)));
  const introduced = introducedItemIds(input.schedule, input.userVocabulary);
  const ignored = new Set((input.userVocabulary ?? []).filter((u) => !u.deleted_at && u.status === 'ignored').map((u) => u.item_id));
  const encounters = new Map((input.userVocabulary ?? []).map((u) => [u.item_id, u.media_encounters]));
  for (const [id, n] of input.mediaEncounters ?? []) encounters.set(id, Math.max(n, encounters.get(id) ?? 0));

  let grammarPick: string | undefined;
  if (input.includeGrammar !== false) {
    grammarPick = milestone.grammarIds.find((id) => !introduced.has(id) && prerequisitesMet(content, id, introduced));
  }

  const window = Math.max(1, input.window ?? Math.max(4, 2 * count));
  const candidates = milestone.vocabIds
    .map((id) => content.vocab.get(id))
    .filter((v): v is VocabularyItem => !!v && !introduced.has(v.id) && !ignored.has(v.id))
    .map((item, pos) => ({ item, inWindow: pos < window }))
    .filter(({ item, inWindow }) => inWindow || (encounters.get(item.id) ?? 0) > 0)
    .map(({ item, inWindow }, i) => ({
      item,
      i,
      inWindow,
      score:
        priorityScore(
          { item, interests: input.interests, activeMilestoneId, mediaEncounters: encounters.get(item.id) },
          input.weights,
        ) * INTENT_FACTOR[item.intent],
    }))
    .sort((a, b) => b.score - a.score || a.i - b.i);

  const vocabSlots = grammarPick ? count - 1 : count;
  // At most one word per lesson may come from beyond the window (pulled in because the
  // learner's media uses it), so the authored sequence still leads.
  const picks: string[] = [];
  let pulled = 0;
  for (const c of candidates) {
    if (picks.length >= vocabSlots) break;
    if (!c.inWindow) {
      if (pulled >= 1) continue;
      pulled++;
    }
    picks.push(c.item.id);
  }
  if (grammarPick) picks.push(grammarPick);
  return picks;
}

// ---------------------------------------------------------------------------
// Milestone can-do evaluation
// ---------------------------------------------------------------------------

/**
 * Minimum FSRS stability (days) for evidence without an explicit
 * minStability. Three days means the item survived at least one real spaced
 * interval, not just same-day learning steps. Tunable.
 */
export const DEFAULT_MIN_STABILITY = 3;

export interface EvidenceStatus {
  itemId: string;
  skill: Skill;
  required: number;
  stability: number | null;
  met: boolean;
}

export interface CanDoStatus {
  id: string;
  statement: string;
  /** False when the can-do has no evidence defined yet. */
  measurable: boolean;
  met: boolean;
  /** Fraction of evidence met, 0-1. */
  progress: number;
  evidence: EvidenceStatus[];
}

export interface MilestoneStatus {
  milestoneId: string;
  canDos: CanDoStatus[];
  /** All measurable can-dos met (and at least one is measurable). */
  achieved: boolean;
  /** Fraction of measurable can-dos met. */
  progress: number;
}

const rowKey = (itemId: string, skill: Skill) => `${itemId}\u0000${skill}`;

function indexRows(rows: readonly ReviewScheduleRow[]): Map<string, ReviewScheduleRow> {
  const m = new Map<string, ReviewScheduleRow>();
  for (const r of rows) {
    if (r.deleted_at) continue;
    const k = rowKey(r.item_id, r.skill);
    const prev = m.get(k);
    if (!prev || r.updated_at > prev.updated_at) m.set(k, r);
  }
  return m;
}

/** A row counts as evidence when it is reviewed (not new/suspended) and stable enough. */
function evidenceMet(row: ReviewScheduleRow | undefined, required: number): boolean {
  if (!row || row.suspended) return false;
  if (row.memory.state === 'new' || row.memory.reps === 0) return false;
  return row.memory.stability >= required;
}

export function evaluateCanDo(canDo: CanDo, rows: readonly ReviewScheduleRow[] | Map<string, ReviewScheduleRow>, defaultMinStability = DEFAULT_MIN_STABILITY): CanDoStatus {
  const idx = rows instanceof Map ? rows : indexRows(rows);
  const evidence = canDo.evidence.map((ev): EvidenceStatus => {
    const row = idx.get(rowKey(ev.itemId, ev.skill));
    const required = ev.minStability ?? defaultMinStability;
    return { itemId: ev.itemId, skill: ev.skill, required, stability: row && !row.suspended ? row.memory.stability : null, met: evidenceMet(row, required) };
  });
  const measurable = evidence.length > 0;
  const metCount = evidence.filter((e) => e.met).length;
  return {
    id: canDo.id,
    statement: canDo.statement,
    measurable,
    met: measurable && metCount === evidence.length,
    progress: measurable ? metCount / evidence.length : 0,
    evidence,
  };
}

export function evaluateMilestone(milestone: Milestone, rows: readonly ReviewScheduleRow[], defaultMinStability = DEFAULT_MIN_STABILITY): MilestoneStatus {
  const idx = indexRows(rows);
  const canDos = milestone.canDos.map((c) => evaluateCanDo(c, idx, defaultMinStability));
  const measurable = canDos.filter((c) => c.measurable);
  const met = measurable.filter((c) => c.met).length;
  return {
    milestoneId: milestone.id,
    canDos,
    achieved: measurable.length > 0 && met === measurable.length,
    progress: measurable.length ? met / measurable.length : 0,
  };
}

/** The first milestone (by order) that is not yet achieved, or null if all are. */
export function nextMilestone(content: ContentIndex, rows: readonly ReviewScheduleRow[]): Milestone | null {
  for (const m of content.milestonesInOrder) if (!evaluateMilestone(m, rows).achieved) return m;
  return null;
}
