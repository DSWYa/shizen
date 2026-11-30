/**
 * Daily lesson planning.
 *
 * Every lesson is built around one scene: a real line from the learner's own
 * episodes when one fits, otherwise one example sentence (see scene.ts and
 * docs/research/LEARNING_RESEARCH.md). Scaled by mode:
 *   scene (listen cold -> text -> meaning -> breakdown of every word)
 *   -> introduce (new items the scene doesn't contain) -> practice (retrieval,
 *   recorded as real reviews) -> ear training (other real lines with the same
 *   words) -> gap-fill -> produce (an original sentence) -> hear the scene again
 *   -> optional due reviews.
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
import { buildCloze, grammarInLine, pickEarLines, type ClozeTask, type SceneLine, type SceneSegment } from './scene';

/** The line a lesson is built around. */
export type SceneAnchor =
  | { kind: 'clip'; clip: LessonClip }
  | { kind: 'sentence'; sentenceId: string };

export type LessonStep =
  /** The anchor: listen cold, then the text, the meaning and a breakdown of every word. */
  | { kind: 'scene'; anchor: SceneAnchor; newItemIds: string[]; grammarIds: string[] }
  /** Other real lines with the lesson's words: listen first, then check (many voices). */
  | { kind: 'ear'; lines: SceneLine[]; sentenceIds: string[]; targetIds: string[] }
  /** Which word fits the gap in a real line? */
  | { kind: 'cloze'; tasks: ClozeTask[] }
  /** Hear the anchor once more, at full speed, now that it's understood. */
  | { kind: 'relisten'; anchor: SceneAnchor }
  /** Listen to a sentence first (no text), say what you caught, then see it explained. */
  | { kind: 'encounter'; sentenceId: string; newItemIds: string[] }
  /** The same, but with a real clip from the learner's own media. */
  | { kind: 'clip'; clip: LessonClip }
  /** Meet a new vocabulary item or grammar point. */
  | { kind: 'introduce'; itemId: string }
  /** A graded retrieval exercise; recorded as a review so the item enters the SRS. */
  | { kind: 'exercise'; task: StudyTask }
  /** Write an original sentence using the new items (self-checked against models). */
  | { kind: 'produce'; itemIds: string[]; modelSentenceIds: string[]; modelLines?: SceneLine[] }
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
  segments: readonly (TokenizedSegment & Partial<Pick<SceneSegment, 'translation' | 'speaker'>>)[];
  /** True when this device can play the episode's audio (lesson audio or the media server). */
  playable?: boolean;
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
  /** Real lines in ear training, and gap-fills. */
  earLines: number;
  clozes: number;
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
    earLines: 4,
    clozes: 0,
    maxReviews: 3,
    reviewsFirst: true,
  },
  normal: {
    newItems: 2,
    grammar: true,
    encounters: 1,
    vocabSkills: (v) => (v.intent === 'active' ? ['recall', 'listening', 'written_production'] : ['recall', 'listening']),
    produce: true,
    earLines: 6,
    clozes: 2,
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
    earLines: 10,
    clozes: 3,
    maxReviews: 15,
    reviewsFirst: false,
  },
};

/** Minutes per step kind, used only for the estimate shown to the learner. */
const STEP_MINUTES: Record<Exclude<LessonStep['kind'], 'ear' | 'cloze'>, number> = {
  scene: 2,
  relisten: 0.5,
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
  let best: (LessonClip & { score: number; fragment: number }) | null = null;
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
      const fragment = sceneFragmentPenalty(c.text, c.end_ms - c.start_ms);
      const better =
        !best ||
        heard.length > best.newItemIds.length ||
        (heard.length === best.newItemIds.length &&
          (fragment < best.fragment ||
            (fragment === best.fragment &&
              (otherUnknown < best.otherUnknown || (otherUnknown === best.otherUnknown && c.score > best.score)))));
      if (better) {
        best = { mediaId: src.mediaId, segmentIdxs: c.segmentIdxs, start_ms: c.start_ms, end_ms: c.end_ms, text: c.text, newItemIds: heard, otherUnknown, score: c.score, fragment };
      }
    }
  }
  if (!best) return null;
  const { score: _score, fragment: _fragment, ...clip } = best;
  return clip;
}

/**
 * 0 for a scene that sounds like a whole utterance; higher for a scrap: very
 * short, or cut off after a particle or comma ("笹子さんは…"), which makes a
 * poor centre for a lesson.
 */
export function sceneFragmentPenalty(text: string, durationMs: number): number {
  const t = text.replace(/[\s」』）)\]！!？?。.…♪〜～ー]+$/u, '');
  // "N は？" (what about N?) is a whole question; without the ？ it reads as cut off.
  const cut = !/[？?]\s*$/u.test(text) && /[はがをにでとのもへや、,]$/u.test(t) ? 2 : 0;
  const short = durationMs < 1800 ? 1 : 0;
  return cut + short;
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
    const media = input.media ?? [];
    // The scene: a real clip with a new word when one fits, else the best example sentence.
    const clip = media.length ? pickLessonClip(media, newItemIds, known) : null;
    const sentence = clip ? null : pickEncounterSentences(content, newItemIds, known, 1)[0] ?? null;
    const anchor: SceneAnchor | null = clip ? { kind: 'clip', clip } : sentence ? { kind: 'sentence', sentenceId: sentence.id } : null;
    const anchorTokens = clip
      ? (media.find((m) => m.mediaId === clip.mediaId)?.segments ?? [])
        .filter((sg) => clip.segmentIdxs.includes(sg.idx))
        .flatMap((sg) => sg.tokens ?? [])
      : sentence?.tokens ?? [];
    const anchorGrammar = grammarInLine(anchorTokens, content);
    // Grammar spotted from endings is only shown, never taught from the scene: a
    // new grammar point is "in" the scene only when the sentence was written for it.
    const inAnchor = new Set([
      ...anchorTokens.map((t) => t.vocabId).filter((v): v is string => !!v),
      ...(sentence ? [...sentence.vocabIds, ...sentence.grammarIds] : []),
    ]);
    if (anchor) {
      const grammarIds = [...new Set([...(sentence?.grammarIds ?? []), ...anchorGrammar])];
      steps.push({ kind: 'scene', anchor, newItemIds: newItemIds.filter((id) => inAnchor.has(id)), grammarIds });
    }
    // New items the scene doesn't contain get their own introduction.
    for (const id of newItemIds) if (!inAnchor.has(id)) steps.push({ kind: 'introduce', itemId: id });

    const perItem: StudyTask[][] = newItemIds.map((id) => {
      const v = content.vocab.get(id);
      const skills: Skill[] = v ? shape.vocabSkills(v) : ['grammar_application'];
      return skills.map((skill, i) => ({ itemId: id, skill, reason: 'new' as const, priority: 100 - i }));
    });
    for (const task of interleaveBySkillRound(perItem)) steps.push({ kind: 'exercise', task });

    // Ear training and gap-fills: other real lines with the lesson's words.
    const vocabTargets = newItemIds.filter((id) => content.vocab.has(id));
    const exclude = clip ? { mediaId: clip.mediaId, idxs: clip.segmentIdxs } : null;
    const lines = vocabTargets.length && media.length
      ? pickEarLines(media, vocabTargets, known, { exclude, limit: shape.earLines + shape.clozes })
      : [];
    const clozePool = [...newItemIds, ...introduced].filter((id) => id.startsWith('v:'));
    const clozes: ClozeTask[] = [];
    const usedForCloze = new Set<SceneLine>();
    for (const id of vocabTargets) {
      if (clozes.length >= shape.clozes) break;
      // Prefer a line ear training won't play (the hardest ones), so the gap is in something new.
      const line = [...lines].reverse().find((l) => l.targetIds.includes(id) && !usedForCloze.has(l));
      const task = line ? buildCloze(line, id, content, clozePool) : null;
      if (task && line) {
        clozes.push(task);
        usedForCloze.add(line);
      }
    }
    const earLines = lines.filter((l) => !usedForCloze.has(l)).slice(0, shape.earLines);
    // Without enough real lines, example sentences with the words fill in (read, or heard with a voice).
    const sentenceIds = earLines.length >= 3
      ? []
      : pickEncounterSentences(content, newItemIds, known, 4)
        .map((s) => s.id)
        .filter((id) => id !== sentence?.id)
        .slice(0, 3 - earLines.length);
    if (earLines.length + sentenceIds.length > 0) steps.push({ kind: 'ear', lines: earLines, sentenceIds, targetIds: newItemIds });
    if (clozes.length > 0) steps.push({ kind: 'cloze', tasks: clozes });

    if (shape.produce) {
      const modelSentenceIds = newItemIds
        .flatMap((id) => (content.sentencesByItem.get(id) ?? []).slice(0, 2).map((s) => s.id))
        .filter((id, i, a) => a.indexOf(id) === i)
        .slice(0, 3);
      const modelLines = vocabTargets
        .map((id) => earLines.find((l) => l.targetIds.includes(id)))
        .filter((l, i, a): l is SceneLine => !!l && a.indexOf(l) === i)
        .slice(0, 2);
      steps.push({ kind: 'produce', itemIds: newItemIds, modelSentenceIds, ...(modelLines.length ? { modelLines } : {}) });
    }
    if (anchor) steps.push({ kind: 'relisten', anchor });
  }
  if (due.length > 0) steps.push({ kind: 'review', tasks: due });

  const minutes =
    steps.reduce((m, s) => m + (
      s.kind === 'review' ? s.tasks.length * 0.6
        : s.kind === 'ear' ? (s.lines.length + s.sentenceIds.length) * 0.4
          : s.kind === 'cloze' ? s.tasks.length * 0.5
            : STEP_MINUTES[s.kind]), 0);
  return {
    mode,
    milestoneId,
    newItemIds,
    steps,
    estimatedMinutes: Math.max(1, Math.round(minutes)),
    curriculumExhausted: newItemIds.length === 0,
  };
}
