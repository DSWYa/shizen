/**
 * Session queue building.
 *
 * Policy (see docs/architecture/srs.md):
 * - A session has a fixed budget set by the daily mode. The budget never grows
 *   with the backlog, so missing days never produces a giant session.
 * - Due pairs are ranked by retrievability (most at risk of being forgotten
 *   first), not by how many days overdue they are. Weak pairs get a boost.
 * - Whatever does not fit simply stays due and is picked up by later sessions,
 *   still in retrievability order. We report the remainder honestly.
 * - New items only fill space the reviews leave, and are capped per mode.
 * - The final order interleaves skills and never puts the same item twice in a row.
 */
import type { DailyMode, ReviewScheduleRow, Skill, StudyTask } from '../types';
import { retrievability, type FsrsParams } from './fsrs';
import { scheduleKey } from './replay';

const DAY_MS = 86_400_000;

/** Tasks per session, by daily mode. */
export const SESSION_BUDGET: Record<DailyMode, number> = { low_energy: 3, normal: 10, deep_dive: 30 };
/** Maximum new items per session, by daily mode. Low energy = reviews only. */
export const NEW_ITEM_CAP: Record<DailyMode, number> = { low_energy: 0, normal: 3, deep_dive: 8 };

/** Rough seconds per task by skill (production takes longer than recognition). */
export const SECONDS_PER_TASK: Record<Skill, number> = {
  reading: 20,
  listening: 25,
  recall: 20,
  written_production: 45,
  spoken_production: 35,
  grammar_application: 45,
  handwriting: 40,
};
/** Extra seconds for meeting an item for the first time. */
export const NEW_ITEM_EXTRA_SECONDS = 30;

const WEAKNESS_BOOST = 0.2;
const LEARNING_BOOST = 0.15;

export interface NewCandidate {
  itemId: string;
  skill: Skill;
  /** 0–1, from the learning priority heuristic. Higher first. */
  priority: number;
}

export interface QueueOptions {
  mode?: DailyMode;
  /** Override the mode's task budget. */
  budget?: number;
  /** Override the mode's new-item cap. */
  newLimit?: number;
  /** `scheduleKey`s of weak pairs (from weakness.ts) to boost. */
  weakKeys?: ReadonlySet<string>;
  /** Items the learner could start, beyond review_schedule rows in state 'new'. */
  newCandidates?: readonly NewCandidate[];
  /** At most this many tasks for one item in a session. Default 2. */
  maxPerItem?: number;
  params?: FsrsParams;
}

export interface QueueResult {
  tasks: StudyTask[];
  /** Reviews due now (excludes suspended and never-reviewed pairs). */
  dueTotal: number;
  dueIncluded: number;
  /** Due now but left for later sessions. */
  remainingDue: number;
  newIncluded: number;
  newAvailable: number;
  /** How many sessions of this size the remainder would take. */
  sessionsToClear: number;
  /** Estimated minutes for this session. */
  estimatedMinutes: number;
  /** Earliest due time after `now` among reviewed pairs (for "next review in…"). */
  nextDueAt: string | null;
}

const isLive = (r: ReviewScheduleRow) => r.deleted_at == null && !r.suspended;
const isUnstarted = (r: ReviewScheduleRow) => r.memory.state === 'new' && r.memory.reps === 0;
const cmpStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

function round(n: number) {
  return Math.round(n * 10_000) / 10_000;
}

/** Urgency of a due pair: 1 - retrievability, plus boosts. */
export function duePriority(row: ReviewScheduleRow, now: Date, weak: boolean, params?: FsrsParams): number {
  const r = retrievability(row.memory, now, params);
  let p = 1 - r;
  if (row.memory.state === 'learning' || row.memory.state === 'relearning') p += LEARNING_BOOST;
  if (weak) p += WEAKNESS_BOOST;
  return round(p);
}

export function estimateSeconds(tasks: readonly Pick<StudyTask, 'skill' | 'reason'>[]): number {
  return tasks.reduce((s, t) => s + SECONDS_PER_TASK[t.skill] + (t.reason === 'new' ? NEW_ITEM_EXTRA_SECONDS : 0), 0);
}

/**
 * Interleave: walk the priority order, each time taking the most urgent task
 * whose skill differs from the previous one and whose item differs from the
 * previous one; relax the skill rule (never the item rule, unless it's the
 * only thing left) when nothing qualifies.
 */
export function interleave(tasks: readonly StudyTask[]): StudyTask[] {
  const pool = [...tasks];
  const out: StudyTask[] = [];
  while (pool.length) {
    const prev = out[out.length - 1];
    let idx = prev ? pool.findIndex((t) => t.skill !== prev.skill && t.itemId !== prev.itemId) : 0;
    if (idx < 0) idx = pool.findIndex((t) => t.itemId !== prev!.itemId);
    if (idx < 0) idx = 0;
    out.push(pool.splice(idx, 1)[0]!);
  }
  return out;
}

export function buildQueue(rows: readonly ReviewScheduleRow[], now: Date | string, opts: QueueOptions = {}): QueueResult {
  const at = new Date(now);
  const mode = opts.mode ?? 'normal';
  const budget = Math.max(0, Math.floor(opts.budget ?? SESSION_BUDGET[mode]));
  const newCap = Math.max(0, Math.floor(opts.newLimit ?? NEW_ITEM_CAP[mode]));
  const maxPerItem = Math.max(1, opts.maxPerItem ?? 2);
  const weak = opts.weakKeys ?? new Set<string>();

  const live = rows.filter(isLive);
  const reviewed = live.filter((r) => !isUnstarted(r));
  const due = reviewed.filter((r) => Date.parse(r.memory.due) <= at.getTime());

  let nextDueAt: string | null = null;
  for (const r of reviewed) {
    if (Date.parse(r.memory.due) > at.getTime() && (nextDueAt === null || Date.parse(r.memory.due) < Date.parse(nextDueAt))) {
      nextDueAt = new Date(r.memory.due).toISOString();
    }
  }

  const ranked: StudyTask[] = due
    .map((r) => {
      const isWeak = weak.has(scheduleKey(r.item_id, r.skill));
      return {
        task: {
          itemId: r.item_id,
          skill: r.skill,
          reason: isWeak ? ('weakness' as const) : ('due' as const),
          priority: duePriority(r, at, isWeak, opts.params),
        },
        due: Date.parse(r.memory.due),
      };
    })
    .sort((a, b) => b.task.priority - a.task.priority || a.due - b.due || cmpStr(scheduleKey(a.task.itemId, a.task.skill), scheduleKey(b.task.itemId, b.task.skill)))
    .map((x) => x.task);

  const perItem = new Map<string, number>();
  const take = (t: StudyTask) => {
    const n = perItem.get(t.itemId) ?? 0;
    if (n >= maxPerItem) return false;
    perItem.set(t.itemId, n + 1);
    return true;
  };

  const chosenDue: StudyTask[] = [];
  for (const t of ranked) {
    if (chosenDue.length >= budget) break;
    if (take(t)) chosenDue.push(t);
  }

  // New candidates: unstarted schedule rows + external candidates, de-duplicated.
  const seen = new Set(reviewed.map((r) => scheduleKey(r.item_id, r.skill)));
  const candidates = new Map<string, NewCandidate>();
  for (const r of live.filter(isUnstarted)) candidates.set(scheduleKey(r.item_id, r.skill), { itemId: r.item_id, skill: r.skill, priority: 0.5 });
  for (const c of opts.newCandidates ?? []) {
    const key = scheduleKey(c.itemId, c.skill);
    if (!seen.has(key) && !candidates.has(key)) candidates.set(key, c);
  }
  // Suspended rows are never offered as new either.
  for (const r of rows) if (r.suspended && r.deleted_at == null) candidates.delete(scheduleKey(r.item_id, r.skill));

  const newSorted = [...candidates.values()].sort(
    (a, b) => b.priority - a.priority || cmpStr(scheduleKey(a.itemId, a.skill), scheduleKey(b.itemId, b.skill)),
  );
  // New items only use space reviews leave free, and not while reviews are waiting.
  const newSlots = due.length > chosenDue.length ? 0 : Math.min(newCap, budget - chosenDue.length);
  const chosenNew: StudyTask[] = [];
  for (const c of newSorted) {
    if (chosenNew.length >= newSlots) break;
    const t: StudyTask = { itemId: c.itemId, skill: c.skill, reason: 'new', priority: round(0.1 * Math.min(1, Math.max(0, c.priority))) };
    if (take(t)) chosenNew.push(t);
  }

  const tasks = interleave([...chosenDue, ...chosenNew]);
  const remainingDue = due.length - chosenDue.length;
  return {
    tasks,
    dueTotal: due.length,
    dueIncluded: chosenDue.length,
    remainingDue,
    newIncluded: chosenNew.length,
    newAvailable: candidates.size,
    sessionsToClear: budget > 0 ? Math.ceil(remainingDue / budget) : 0,
    estimatedMinutes: Math.ceil(estimateSeconds(tasks) / 60),
    nextDueAt,
  };
}

export interface DailyLoadEstimate {
  /** Reviews that come due within the next 24 hours (including those due now). */
  reviewsDue: number;
  /** New items one session of this mode would introduce. */
  newItems: number;
  /** Minutes to do all of today's due reviews plus the new items. */
  minutes: number;
  /** Minutes for a single session of this mode (what we actually ask for). */
  sessionMinutes: number;
}

/** Honest estimate of today's review load. */
export function dailyLoadEstimate(rows: readonly ReviewScheduleRow[], now: Date | string, opts: QueueOptions = {}): DailyLoadEstimate {
  const at = new Date(now);
  const horizon = at.getTime() + DAY_MS;
  const dueSoon = rows.filter((r) => isLive(r) && !isUnstarted(r) && Date.parse(r.memory.due) <= horizon);
  const session = buildQueue(rows, at, opts);
  const newTasks = session.tasks.filter((t) => t.reason === 'new');
  const seconds = estimateSeconds(dueSoon.map((r) => ({ skill: r.skill, reason: 'due' as const }))) + estimateSeconds(newTasks);
  return {
    reviewsDue: dueSoon.length,
    newItems: newTasks.length,
    minutes: Math.ceil(seconds / 60),
    sessionMinutes: session.estimatedMinutes,
  };
}
