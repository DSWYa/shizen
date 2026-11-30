/**
 * Daily lesson planning (Phase 3).
 *
 * A lesson is a short, ordered list of steps that follows the brief's flow,
 * scaled by mode:
 *   encounter -> introduce (1-3 items, <= 1 grammar point) -> practice
 *   (retrieval exercises, recorded as real reviews) -> produce (an original
 *   sentence) -> optional due reviews.
 *
 * Pure and deterministic: the caller supplies the learner's rows and the due
 * review tasks (from reviews/queue), so this module never touches storage.
 */
import type { ContentIndex } from '../content-index';
import type {
  DailyMode,
  PriorityWeights,
  ReviewScheduleRow,
  Sentence,
  Skill,
  StudyTask,
  UserVocabularyRow,
  VocabularyItem,
} from '../types';
import { selectClips } from '../media/clips';
import type { TokenizedSegment } from '../media/types';
import { introducedItemIds, nextMilestone, selectNewItems } from './progression';

export type LessonStep =
  /** Listen to a sentence first (no text), say what you caught, then see it explained. */
  | { kind: 'encounter'; sentenceId: string; newItemIds: string[] }
  /** The same, but with a real clip from the learner's own media. */
  | { kind: 'clip'; clip: LessonClip }
  /** Meet a new vocabulary item or grammar point. */
  | { kind: 'introduce'; itemId: string }
  /** A graded retrieval exercise; recorded as a review so the item enters the SRS. */
  | { kind: 'exercise'; task: StudyTask }
  /** Write an original sentence using the new items (self-checked against models). */
  | { kind: 'produce'; itemIds: string[]; modelSentenceIds: string[] }
  /** Due reviews folded into the lesson (bounded by mode). */
  | { kind: 'review'; tasks: StudyTask[] };

/** A moment in the learner's own media that contains a word being taught. */
export interface LessonClip {
  mediaId: string;
  segmentIdxs: number[];
  start_ms: number;
  end_ms: number;
  text: string;
  /** New items heard in the clip. */
  newItemIds: string[];
  /** Words in the clip SHIZEN doesn't know yet (besides the new items). */
  otherUnknown: number;
}

/** Tokenised, timestamped segments of one imported title. */
/** vocab id -> how many dialogue lines of the learner's media contain it. */
export function countMediaEncounters(media: readonly LessonMediaSource[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const src of media) {
    for (const seg of src.segments) {
      const ids = new Set((seg.tokens ?? []).map((t) => t.vocabId).filter((v): v is string => !!v));
      for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return counts;
}

export interface LessonMediaSource {
  mediaId: string;
  segments: readonly TokenizedSegment[];
}

export interface LessonPlan {
  mode: DailyMode;
  milestoneId: string | null;
  newItemIds: string[];
  steps: LessonStep[];
  /** Rough duration for the Home card. */
  estimatedMinutes: number;
  /** Set when there is nothing new left to introduce in any milestone. */
  curriculumExhausted: boolean;
}

export interface PlanLessonInput {
  content: ContentIndex;
  mode: DailyMode;
  schedule: readonly ReviewScheduleRow[];
  userVocabulary?: readonly UserVocabularyRow[];
  interests?: readonly string[];
  weights?: Partial<PriorityWeights> | null;
  /** The learner's active goal; otherwise the first unachieved milestone. */
  goalMilestoneId?: string | null;
  /** Due review tasks, already prioritised (reviews/queue buildQueue). */
  dueTasks?: readonly StudyTask[];
  /** The learner's imported media; a real clip replaces the first encounter when one fits. */
  media?: readonly LessonMediaSource[];
}

interface ModeShape {
  newItems: number;
  grammar: boolean;
  encounters: number;
  /** Skills practised per new vocab item, in order. */
  vocabSkills: (v: VocabularyItem) => Skill[];
  produce: boolean;
  maxReviews: number;
  /** When reviews are due, low energy does reviews instead of new material. */
  reviewsFirst: boolean;
}

const MODE: Record<DailyMode, ModeShape> = {
  low_energy: {
    newItems: 1,
    grammar: false,
    encounters: 1,
    vocabSkills: () => ['recall'],
    produce: false,
    maxReviews: 3,
    reviewsFirst: true,
  },
  normal: {
    newItems: 2,
    grammar: true,
    encounters: 1,
    vocabSkills: (v) => (v.intent === 'active' ? ['recall', 'listening', 'written_production'] : ['recall', 'listening']),
    produce: true,
    maxReviews: 5,
    reviewsFirst: false,
  },
  deep_dive: {
    newItems: 3,
    grammar: true,
    encounters: 2,
    vocabSkills: (v) =>
      v.intent === 'active'
        ? ['recall', 'listening', 'reading', 'written_production']
        : v.intent === 'passive'
          ? ['recall', 'listening', 'reading']
          : ['recall', 'reading'],
    produce: true,
    maxReviews: 15,
    reviewsFirst: false,
  },
};

/** Minutes per step kind, used only for the estimate shown to the learner. */
const STEP_MINUTES: Record<LessonStep['kind'], number> = {
  encounter: 1.5,
  clip: 2,
  introduce: 0.75,
  exercise: 0.5,
  produce: 2,
  review: 0, // counted per task below
};

/**
 * Pick sentences for the encounter: each contains at least one new item, and
 * apart from the new items it is as familiar as possible. Ties go to shorter
 * sentences, then to content order (deterministic).
 */
export function pickEncounterSentences(
  content: ContentIndex,
  newItemIds: readonly string[],
  known: ReadonlySet<string>,
  count: number,
): Sentence[] {
  const newSet = new Set(newItemIds);
  const seen = new Set<string>();
  const scored: { s: Sentence; covered: number; unknown: number; order: number }[] = [];
  let order = 0;
  for (const id of newItemIds) {
    for (const s of content.sentencesByItem.get(id) ?? []) {
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      const ids = [...s.vocabIds, ...s.grammarIds];
      const covered = ids.filter((x) => newSet.has(x)).length;
      const unknown = ids.filter((x) => !newSet.has(x) && !known.has(x)).length;
      scored.push({ s, covered, unknown, order: order++ });
    }
  }
  // Prefer: fewest other unknowns (<= 1 ideally), then most new items covered, then short.
  scored.sort((a, b) => a.unknown - b.unknown || b.covered - a.covered || a.s.ja.length - b.s.ja.length || a.order - b.order);
  const itemsOf = (s: Sentence) => [...s.vocabIds, ...s.grammarIds].filter((x) => newSet.has(x));
  const picks: Sentence[] = [];
  const coveredItems = new Set<string>();
  while (picks.length < count) {
    const rest = scored.filter((c) => !picks.includes(c.s));
    if (rest.length === 0) break;
    // Later encounters prefer sentences that cover a new item not yet heard.
    const next = rest.find((c) => itemsOf(c.s).some((x) => !coveredItems.has(x))) ?? rest[0]!;
    picks.push(next.s);
    for (const x of itemsOf(next.s)) coveredItems.add(x);
  }
  return picks;
}

/** Interleave practice so the same item is not drilled back-to-back. */
function interleaveBySkillRound(perItem: StudyTask[][]): StudyTask[] {
  const out: StudyTask[] = [];
  const longest = Math.max(0, ...perItem.map((l) => l.length));
  for (let round = 0; round < longest; round++) for (const list of perItem) if (list[round]) out.push(list[round]!);
  return out;
}

/**
 * Find a short clip (1.2-8 s of dialogue) in the learner's media that contains
 * at least one of the new items. Prefers clips with the fewest other unknown
 * words, then the clip selector's own score. A beginner knows few words, so
 * the known-ratio floor is dropped here; the cap on other unknowns keeps it
 * from being overwhelming. Deterministic.
 */
export function pickLessonClip(
  sources: readonly LessonMediaSource[],
  newItemIds: readonly string[],
  known: ReadonlySet<string>,
  maxOtherUnknown = 4,
): LessonClip | null {
  const want = new Set(newItemIds);
  let best: (LessonClip & { score: number }) | null = null;
  for (const src of sources) {
    const candidates = selectClips(src.segments, known, {
      minMs: 1200,
      maxMs: 8000,
      minUnknown: 1,
      maxUnknown: maxOtherUnknown + want.size,
      minKnownRatio: 0,
      limit: 200,
    });
    for (const c of candidates) {
      const heard = c.unknown.filter((u) => want.has(u));
      if (heard.length === 0) continue;
      const otherUnknown = c.unknown.length - heard.length;
      if (otherUnknown > maxOtherUnknown) continue;
      const better =
        !best ||
        heard.length > best.newItemIds.length ||
        (heard.length === best.newItemIds.length &&
          (otherUnknown < best.otherUnknown || (otherUnknown === best.otherUnknown && c.score > best.score)));
      if (better) {
        best = { mediaId: src.mediaId, segmentIdxs: c.segmentIdxs, start_ms: c.start_ms, end_ms: c.end_ms, text: c.text, newItemIds: heard, otherUnknown, score: c.score };
      }
    }
  }
  if (!best) return null;
  const { score: _score, ...clip } = best;
  return clip;
}

export function planLesson(input: PlanLessonInput): LessonPlan {
  const { content, mode } = input;
  const shape = MODE[mode];
  const due = [...(input.dueTasks ?? [])].slice(0, shape.maxReviews);
  const introduced = introducedItemIds(input.schedule, input.userVocabulary);

  // Low energy with reviews waiting: a couple of reviews, nothing new.
  if (shape.reviewsFirst && due.length > 0) {
    const tasks = due.slice(0, 3);
    return {
      mode,
      milestoneId: input.goalMilestoneId ?? nextMilestone(content, input.schedule)?.id ?? null,
      newItemIds: [],
      steps: [{ kind: 'review', tasks }],
      estimatedMinutes: Math.max(1, Math.round(tasks.length * 0.6)),
      curriculumExhausted: false,
    };
  }

  // Active milestone: the goal if it still has new material, else the first milestone that does.
  const candidates = [
    ...(input.goalMilestoneId ? [input.goalMilestoneId] : []),
    ...content.milestonesInOrder.map((m) => m.id),
  ];
  let milestoneId: string | null = null;
  let newItemIds: string[] = [];
  const heard = countMediaEncounters(input.media ?? []);
  for (const id of candidates) {
    const picks = selectNewItems({
      content,
      activeMilestoneId: id,
      schedule: input.schedule,
      userVocabulary: input.userVocabulary,
      interests: input.interests,
      weights: input.weights,
      count: shape.newItems + (shape.grammar ? 1 : 0),
      includeGrammar: shape.grammar,
      // Stay close to the milestone's authored teaching order: a narrow window
      // means the first lesson opens with はじめまして / よろしく, not さん.
      window: shape.newItems + 2,
      // Words from the learner's own episodes jump the window, so lessons can open with a clip.
      mediaEncounters: heard,
    });
    // A grammar point counts toward the slot budget only when grammar is allowed.
    const vocab = picks.filter((p) => p.startsWith('v:')).slice(0, shape.newItems);
    const grammar = shape.grammar ? picks.filter((p) => p.startsWith('g:')).slice(0, 1) : [];
    if (vocab.length + grammar.length > 0) {
      milestoneId = id;
      newItemIds = [...vocab, ...grammar];
      break;
    }
  }

  const steps: LessonStep[] = [];
  if (newItemIds.length > 0) {
    const known = new Set(introduced);
    const clip = input.media?.length ? pickLessonClip(input.media, newItemIds, known) : null;
    if (clip) steps.push({ kind: 'clip', clip });
    const sentenceEncounters = Math.max(0, shape.encounters - (clip ? 1 : 0));
    for (const s of pickEncounterSentences(content, newItemIds, known, sentenceEncounters)) {
      steps.push({ kind: 'encounter', sentenceId: s.id, newItemIds: newItemIds.filter((i) => [...s.vocabIds, ...s.grammarIds].includes(i)) });
    }
    for (const id of newItemIds) steps.push({ kind: 'introduce', itemId: id });

    const perItem: StudyTask[][] = newItemIds.map((id) => {
      const v = content.vocab.get(id);
      const skills: Skill[] = v ? shape.vocabSkills(v) : ['grammar_application'];
      return skills.map((skill, i) => ({ itemId: id, skill, reason: 'new' as const, priority: 100 - i }));
    });
    for (const task of interleaveBySkillRound(perItem)) steps.push({ kind: 'exercise', task });

    if (shape.produce) {
      const modelSentenceIds = newItemIds
        .flatMap((id) => (content.sentencesByItem.get(id) ?? []).slice(0, 2).map((s) => s.id))
        .filter((id, i, a) => a.indexOf(id) === i)
        .slice(0, 3);
      steps.push({ kind: 'produce', itemIds: newItemIds, modelSentenceIds });
    }
  }
  if (due.length > 0) steps.push({ kind: 'review', tasks: due });

  const minutes =
    steps.reduce((m, s) => m + (s.kind === 'review' ? s.tasks.length * 0.6 : STEP_MINUTES[s.kind]), 0);
  return {
    mode,
    milestoneId,
    newItemIds,
    steps,
    estimatedMinutes: Math.max(1, Math.round(minutes)),
    curriculumExhausted: newItemIds.length === 0,
  };
}
