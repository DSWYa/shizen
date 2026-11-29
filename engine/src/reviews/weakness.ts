/**
 * Weakness detection from the review log.
 *
 * Mistakes feed reinforcement, never punishment: the output is a short list of
 * suggestions ("this could use a little focused practice"), not a score.
 */
import { SKILLS, type ErrorCategory, type ReviewEventRow, type Skill } from '../types';
import { compareEvents, scheduleKey } from './replay';

const DAY_MS = 86_400_000;

export interface WeaknessOptions {
  now: Date | string;
  /** Only events in this window count as "recent". Default 30 days. */
  windowDays?: number;
  /** Minimum recent reviews of a pair before judging it. Default 3. */
  minReviews?: number;
  /** Recent again-rate at or above which a pair is weak. Default 0.34. */
  againRateThreshold?: number;
  /** Lifetime lapses at or above which a pair is weak. Default 3. */
  lapseThreshold?: number;
  /** Minimum occurrences for a recurring error category. Default 3. */
  minErrorCount?: number;
}

export interface WeakPair {
  itemId: string;
  skill: Skill;
  recentReviews: number;
  recentAgainRate: number;
  /** Lifetime lapses: again after the pair had been answered successfully. */
  lapses: number;
  /** Lapses / successful reviews over the pair's lifetime. */
  lapseRate: number;
  /** 0–1, higher = weaker. */
  score: number;
}

export interface ErrorPattern {
  category: ErrorCategory;
  count: number;
  /** Share of recent events that showed this error. */
  share: number;
  itemIds: string[];
  /** Skill where the error appears most. */
  skill: Skill;
}

export interface Recommendation {
  skill: Skill;
  itemIds: string[];
  reason: string;
  kind: 'weak_items' | 'error_pattern';
}

const ERROR_LABEL: Record<ErrorCategory, string> = {
  typo: 'Small typos',
  vocabulary: 'Word choice',
  particle: 'Particles',
  conjugation: 'Conjugation',
  grammar: 'Grammar patterns',
  unnatural: 'Natural phrasing',
  register: 'Register (casual vs polite)',
  kana_shape: 'Kana shapes',
  kanji_reading: 'Kanji readings',
};

const SKILL_LABEL: Record<Skill, string> = {
  reading: 'reading',
  listening: 'listening',
  recall: 'recall',
  written_production: 'writing',
  spoken_production: 'speaking',
  grammar_application: 'grammar use',
  handwriting: 'handwriting',
};

function live(events: readonly ReviewEventRow[]) {
  return events.filter((e) => e.deleted_at == null).slice().sort(compareEvents);
}

function windowStart(opts: WeaknessOptions) {
  return new Date(opts.now).getTime() - (opts.windowDays ?? 30) * DAY_MS;
}

/** Weak (item, skill) pairs, weakest first. */
export function detectWeakPairs(events: readonly ReviewEventRow[], opts: WeaknessOptions): WeakPair[] {
  const minReviews = opts.minReviews ?? 3;
  const againThreshold = opts.againRateThreshold ?? 0.34;
  const lapseThreshold = opts.lapseThreshold ?? 3;
  const since = windowStart(opts);
  const nowMs = new Date(opts.now).getTime();

  type Acc = { itemId: string; skill: Skill; recent: number; recentAgain: number; successes: number; lapses: number; everSucceeded: boolean };
  const acc = new Map<string, Acc>();
  for (const e of live(events)) {
    const t = Date.parse(e.reviewed_at);
    if (t > nowMs) continue;
    const key = scheduleKey(e.item_id, e.skill);
    const a = acc.get(key) ?? { itemId: e.item_id, skill: e.skill, recent: 0, recentAgain: 0, successes: 0, lapses: 0, everSucceeded: false };
    if (e.grade === 'again') {
      if (a.everSucceeded) a.lapses += 1;
    } else {
      a.successes += 1;
      a.everSucceeded = true;
    }
    if (t >= since) {
      a.recent += 1;
      if (e.grade === 'again') a.recentAgain += 1;
    }
    acc.set(key, a);
  }

  const out: WeakPair[] = [];
  for (const a of acc.values()) {
    if (a.recent === 0) continue; // nothing recent: no evidence it is weak *now*
    const recentAgainRate = a.recent ? a.recentAgain / a.recent : 0;
    const lapseRate = a.successes ? a.lapses / a.successes : 0;
    const weakByAgain = a.recent >= minReviews && recentAgainRate >= againThreshold;
    const weakByLapses = a.lapses >= lapseThreshold;
    if (!weakByAgain && !weakByLapses) continue;
    const score = Math.min(1, 0.6 * recentAgainRate + 0.4 * Math.min(1, a.lapses / (lapseThreshold * 2)));
    out.push({ itemId: a.itemId, skill: a.skill, recentReviews: a.recent, recentAgainRate, lapses: a.lapses, lapseRate, score });
  }
  return out.sort((x, y) => y.score - x.score || (x.itemId < y.itemId ? -1 : x.itemId > y.itemId ? 1 : 0) || SKILLS.indexOf(x.skill) - SKILLS.indexOf(y.skill));
}

/** Recurring error categories in the recent window, most frequent first. */
export function detectErrorPatterns(events: readonly ReviewEventRow[], opts: WeaknessOptions): ErrorPattern[] {
  const minCount = opts.minErrorCount ?? 3;
  const since = windowStart(opts);
  const nowMs = new Date(opts.now).getTime();
  const recent = live(events).filter((e) => {
    const t = Date.parse(e.reviewed_at);
    return t >= since && t <= nowMs;
  });
  const by = new Map<ErrorCategory, { count: number; items: Set<string>; skills: Map<Skill, number> }>();
  for (const e of recent) {
    for (const c of new Set(e.errors)) {
      const b = by.get(c) ?? { count: 0, items: new Set<string>(), skills: new Map<Skill, number>() };
      b.count += 1;
      b.items.add(e.item_id);
      b.skills.set(e.skill, (b.skills.get(e.skill) ?? 0) + 1);
      by.set(c, b);
    }
  }
  const out: ErrorPattern[] = [];
  for (const [category, b] of by) {
    if (b.count < minCount) continue;
    // A recurring pattern spans more than one item; one item repeated is a weak pair, not a pattern.
    if (b.items.size < 2) continue;
    const skill = [...b.skills.entries()].sort((x, y) => y[1] - x[1] || SKILLS.indexOf(x[0]) - SKILLS.indexOf(y[0]))[0]![0];
    out.push({ category, count: b.count, share: b.count / recent.length, itemIds: [...b.items].sort(), skill });
  }
  return out.sort((x, y) => y.count - x.count || (x.category < y.category ? -1 : 1));
}

/** Keys (`scheduleKey`) of weak pairs, for boosting in the queue. */
export function weakKeys(events: readonly ReviewEventRow[], opts: WeaknessOptions): Set<string> {
  return new Set(detectWeakPairs(events, opts).map((p) => scheduleKey(p.itemId, p.skill)));
}

/**
 * Recommendations for the Progress page. Calm wording; at most `limit` (default 5).
 * Weak pairs are grouped by skill; error patterns become their own entries.
 */
export function buildRecommendations(events: readonly ReviewEventRow[], opts: WeaknessOptions & { limit?: number }): Recommendation[] {
  const recs: Recommendation[] = [];
  for (const p of detectErrorPatterns(events, opts)) {
    recs.push({
      kind: 'error_pattern',
      skill: p.skill,
      itemIds: p.itemIds,
      reason: `${ERROR_LABEL[p.category]} came up in ${p.count} recent answers. A short focused set could help it settle.`,
    });
  }
  const bySkill = new Map<Skill, WeakPair[]>();
  for (const p of detectWeakPairs(events, opts)) bySkill.set(p.skill, [...(bySkill.get(p.skill) ?? []), p]);
  const skillGroups = [...bySkill.entries()].sort((a, b) => b[1].length - a[1].length || SKILLS.indexOf(a[0]) - SKILLS.indexOf(b[0]));
  for (const [skill, pairs] of skillGroups) {
    const n = pairs.length;
    recs.push({
      kind: 'weak_items',
      skill,
      itemIds: pairs.map((p) => p.itemId),
      reason: `${n} ${n === 1 ? 'item keeps' : 'items keep'} slipping in ${SKILL_LABEL[skill]}. They'll come up a little more often, in fresh sentences.`,
    });
  }
  return recs.slice(0, opts.limit ?? 5);
}
