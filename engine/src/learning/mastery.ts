/**
 * Per-skill mastery summaries from review_schedule rows (Progress screen).
 *
 * Recognition and production are reported separately because they are
 * separate rows. Retention figures are model ESTIMATES from FSRS stability,
 * not measured comprehension; label them as such in the UI.
 */
import { FSRS6_DEFAULT_DECAY } from 'ts-fsrs';
import { SKILLS, type ReviewScheduleRow, type Skill } from '../types';
import { kindOfId, type ContentKind } from '../content-index';

/** Stability (days) at which an item counts as "mature". Tunable. */
export const MATURE_STABILITY_DAYS = 21;

export interface SkillSummary {
  skill: Skill;
  /** Live, non-suspended rows. */
  tracked: number;
  new: number;
  learning: number;
  review: number;
  relearning: number;
  mature: number;
  suspended: number;
  /** Due at or before `now`. */
  due: number;
  lapses: number;
  averageStability: number | null;
  /** Mean estimated probability of recall now (FSRS forgetting curve). ESTIMATE. */
  estimatedRetention: number | null;
  /** 0-1 strength: mean of min(1, stability / mature threshold). */
  strength: number;
}

export interface MasteryOptions {
  now?: Date | string;
  matureStability?: number;
  /** Only rows whose item id is of this content kind (e.g. 'kana' for handwriting). */
  kind?: ContentKind;
  /** Only these item ids. */
  itemIds?: ReadonlySet<string> | readonly string[];
  /** FSRS decay parameter; defaults to the FSRS-6 default. */
  decay?: number;
}

/**
 * FSRS forgetting curve R(t, S) = (1 + factor * t / S) ^ -decay, where factor
 * makes R(S, S) = 0.9. Matches ts-fsrs for FSRS-5/6 parameterisations.
 */
export function approxRetrievability(elapsedDays: number, stability: number, decay: number = FSRS6_DEFAULT_DECAY): number {
  if (!(stability > 0)) return 0;
  const t = Math.max(0, elapsedDays);
  const factor = Math.pow(0.9, -1 / decay) - 1;
  return Math.pow(1 + (factor * t) / stability, -decay);
}

const DAY_MS = 86_400_000;

function emptySummary(skill: Skill): SkillSummary {
  return { skill, tracked: 0, new: 0, learning: 0, review: 0, relearning: 0, mature: 0, suspended: 0, due: 0, lapses: 0, averageStability: null, estimatedRetention: null, strength: 0 };
}

export function summarizeMastery(rows: readonly ReviewScheduleRow[], opts: MasteryOptions = {}): Record<Skill, SkillSummary> {
  const now = opts.now ? new Date(opts.now).getTime() : Date.now();
  const mature = opts.matureStability ?? MATURE_STABILITY_DAYS;
  const ids = opts.itemIds ? new Set(opts.itemIds) : null;
  const out = Object.fromEntries(SKILLS.map((s) => [s, emptySummary(s)])) as Record<Skill, SkillSummary>;
  const acc = Object.fromEntries(SKILLS.map((s) => [s, { stab: 0, stabN: 0, ret: 0, retN: 0, strength: 0 }])) as Record<
    Skill,
    { stab: number; stabN: number; ret: number; retN: number; strength: number }
  >;

  for (const r of rows) {
    if (r.deleted_at) continue;
    if (opts.kind && kindOfId(r.item_id) !== opts.kind) continue;
    if (ids && !ids.has(r.item_id)) continue;
    const s = out[r.skill];
    if (!s) continue;
    if (r.suspended) {
      s.suspended++;
      continue;
    }
    s.tracked++;
    s[r.memory.state]++;
    s.lapses += r.memory.lapses;
    if (new Date(r.memory.due).getTime() <= now) s.due++;
    if (r.memory.state !== 'new' && r.memory.reps > 0) {
      const a = acc[r.skill];
      a.stab += r.memory.stability;
      a.stabN++;
      a.strength += Math.min(1, r.memory.stability / mature);
      if (r.memory.stability >= mature) s.mature++;
      if (r.memory.last_review) {
        const elapsed = (now - new Date(r.memory.last_review).getTime()) / DAY_MS;
        a.ret += approxRetrievability(elapsed, r.memory.stability, opts.decay);
        a.retN++;
      }
    }
  }
  for (const skill of SKILLS) {
    const s = out[skill];
    const a = acc[skill];
    s.averageStability = a.stabN ? a.stab / a.stabN : null;
    s.estimatedRetention = a.retN ? a.ret / a.retN : null;
    s.strength = s.tracked ? a.strength / s.tracked : 0;
  }
  return out;
}

/** Recognition vs production at a glance: reading+listening vs written+spoken production. */
export function recognitionVsProduction(summary: Record<Skill, SkillSummary>): { recognition: number; production: number } {
  const avg = (skills: Skill[]) => {
    const tracked = skills.reduce((n, s) => n + summary[s].tracked, 0);
    if (!tracked) return 0;
    return skills.reduce((n, s) => n + summary[s].strength * summary[s].tracked, 0) / tracked;
  };
  return { recognition: avg(['reading', 'listening']), production: avg(['written_production', 'spoken_production']) };
}

/** Weakest tracked items for one skill (lowest stability, most lapses first). */
export function weakestItems(rows: readonly ReviewScheduleRow[], skill: Skill, limit = 5): string[] {
  return rows
    .filter((r) => !r.deleted_at && !r.suspended && r.skill === skill && r.memory.state !== 'new')
    .sort((a, b) => a.memory.stability - b.memory.stability || b.memory.lapses - a.memory.lapses)
    .slice(0, limit)
    .map((r) => r.item_id);
}
