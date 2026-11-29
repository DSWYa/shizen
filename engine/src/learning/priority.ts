/**
 * Vocabulary priority heuristic (brief: "Curriculum").
 *
 *   priority = 0.30 spokenFrequency + 0.30 usefulness + 0.20 personalInterest
 *            + 0.10 lessonRelevance + 0.10 mediaExposure
 *
 * Weights are tunable (UserPreferencesRow.priority_weights) and are
 * normalised by their sum, so overrides need not add up to 1.
 */
import type { PriorityWeights, VocabularyItem } from '../types';

export const DEFAULT_PRIORITY_WEIGHTS: Readonly<PriorityWeights> = Object.freeze({
  spokenFrequency: 0.3,
  usefulness: 0.3,
  personalInterest: 0.2,
  lessonRelevance: 0.1,
  mediaExposure: 0.1,
});

/**
 * Learner interest labels -> content topics. Interests are free text in
 * preferences; anything not listed here is matched against topics directly.
 */
export const INTEREST_TOPIC_ALIASES: Readonly<Record<string, readonly string[]>> = Object.freeze({
  anime: ['anime-manga'],
  manga: ['anime-manga'],
  'anime-manga': ['anime-manga'],
  gaming: ['gaming'],
  games: ['gaming'],
  'video games': ['gaming'],
  tech: ['tech'],
  computers: ['tech'],
  technology: ['tech'],
  programming: ['tech'],
  music: ['music'],
  food: ['food', 'drinks', 'restaurant'],
  'daily life': ['daily-life', 'konbini'],
  'daily-life': ['daily-life', 'konbini'],
  'life in japan': ['daily-life', 'konbini'],
  travel: ['restaurant', 'konbini', 'payment'],
});

export interface PriorityInput {
  item: VocabularyItem;
  /** Learner interests (UserPreferencesRow.interests). */
  interests?: readonly string[];
  /** The learner's currently active milestone id, if any. */
  activeMilestoneId?: string | null;
  /** How often the learner met this item in their media (UserVocabularyRow.media_encounters). */
  mediaEncounters?: number;
}

export interface PriorityBreakdown {
  score: number;
  components: Record<keyof PriorityWeights, number>;
}

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

/** Content topics implied by a list of free-text interests. */
export function topicsForInterests(interests: readonly string[]): Set<string> {
  const out = new Set<string>();
  for (const raw of interests) {
    const key = raw.trim().toLowerCase();
    if (!key) continue;
    for (const t of INTEREST_TOPIC_ALIASES[key] ?? [key]) out.add(t);
  }
  return out;
}

/**
 * Personal interest: the item's authored baseline, boosted when the item's
 * topics match the learner's interests. Without interests, the baseline.
 */
export function interestScore(item: VocabularyItem, interests: readonly string[] = []): number {
  const base = clamp01(item.priority.personalInterest);
  if (interests.length === 0) return base;
  const topics = topicsForInterests(interests);
  const match = item.topics.some((t) => topics.has(t));
  return match ? clamp01(Math.max(base, 0.5) + 0.5) : base;
}

/** Saturating media exposure: 0 encounters -> 0, 5 -> ~0.63, 15 -> ~0.95. */
export function mediaExposureScore(encounters = 0): number {
  if (!(encounters > 0)) return 0;
  return clamp01(1 - Math.exp(-encounters / 5));
}

/** Merge partial overrides over the defaults; negative/NaN weights become 0. */
export function resolveWeights(overrides?: Partial<PriorityWeights> | null): PriorityWeights {
  const w = { ...DEFAULT_PRIORITY_WEIGHTS, ...(overrides ?? {}) };
  for (const k of Object.keys(w) as (keyof PriorityWeights)[]) {
    if (!Number.isFinite(w[k]) || w[k] < 0) w[k] = 0;
  }
  return w;
}

export function priorityBreakdown(input: PriorityInput, weights?: Partial<PriorityWeights> | null): PriorityBreakdown {
  const w = resolveWeights(weights);
  const { item } = input;
  const components: Record<keyof PriorityWeights, number> = {
    spokenFrequency: clamp01(item.priority.spokenFrequency),
    usefulness: clamp01(item.priority.usefulness),
    personalInterest: interestScore(item, input.interests),
    lessonRelevance: input.activeMilestoneId && item.milestones.includes(input.activeMilestoneId) ? 1 : 0,
    mediaExposure: mediaExposureScore(input.mediaEncounters),
  };
  const total = w.spokenFrequency + w.usefulness + w.personalInterest + w.lessonRelevance + w.mediaExposure;
  if (total <= 0) return { score: 0, components };
  const score =
    (w.spokenFrequency * components.spokenFrequency +
      w.usefulness * components.usefulness +
      w.personalInterest * components.personalInterest +
      w.lessonRelevance * components.lessonRelevance +
      w.mediaExposure * components.mediaExposure) /
    total;
  return { score: clamp01(score), components };
}

/** Priority score in [0, 1]. Higher = learn sooner. */
export function priorityScore(input: PriorityInput, weights?: Partial<PriorityWeights> | null): number {
  return priorityBreakdown(input, weights).score;
}

export interface RankOptions {
  interests?: readonly string[];
  activeMilestoneId?: string | null;
  /** vocab id -> media encounters. */
  mediaEncounters?: ReadonlyMap<string, number>;
  weights?: Partial<PriorityWeights> | null;
}

/** Items sorted by descending priority (stable: ties keep input order). */
export function rankVocabulary(items: readonly VocabularyItem[], opts: RankOptions = {}): { item: VocabularyItem; score: number }[] {
  return items
    .map((item, i) => ({
      item,
      i,
      score: priorityScore(
        { item, interests: opts.interests, activeMilestoneId: opts.activeMilestoneId, mediaEncounters: opts.mediaEncounters?.get(item.id) },
        opts.weights,
      ),
    }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map(({ item, score }) => ({ item, score }));
}
