import { describe, expect, it } from 'vitest';
import { content } from '../content';
import type { ReviewScheduleRow, StudyTask } from '../types';
import { pickEncounterSentences, planLesson } from './lesson';

const due = (n: number): StudyTask[] =>
  Array.from({ length: n }, (_, i) => ({ itemId: `v:x${i}`, skill: 'recall' as const, reason: 'due' as const, priority: 1 }));

const row = (item_id: string): ReviewScheduleRow => ({
  id: item_id, user_id: 'u', created_at: '', updated_at: '', rev: 1, deleted_at: null, item_id, skill: 'recall',
  memory: { due: '', stability: 1, difficulty: 5, elapsed_days: 0, scheduled_days: 1, reps: 1, lapses: 0, state: 'learning', last_review: null },
  successful_recalls: 1, suspended: false,
});

describe('planLesson', () => {
  it('starts a brand-new learner on the first milestone with scene → practice → ear → produce → relisten', () => {
    const plan = planLesson({ content, mode: 'normal', schedule: [] });
    expect(plan.milestoneId).toBe(content.milestonesInOrder[0]!.id);
    expect(plan.newItemIds.length).toBeGreaterThanOrEqual(1);
    expect(plan.newItemIds.length).toBeLessThanOrEqual(3);
    expect(plan.newItemIds.filter((id) => id.startsWith('g:')).length).toBeLessThanOrEqual(1);
    const kinds = plan.steps.map((s) => s.kind);
    expect(kinds[0]).toBe('scene');
    expect(kinds.indexOf('scene')).toBeLessThan(kinds.indexOf('exercise'));
    expect(kinds.indexOf('exercise')).toBeLessThan(kinds.indexOf('produce'));
    expect(kinds.at(-1)).toBe('relisten');
    // Every new item is taught: in the scene's breakdown or in its own introduction.
    const scene = plan.steps[0]!;
    const taught = new Set([...(scene.kind === 'scene' ? scene.newItemIds : []), ...plan.steps.flatMap((s) => (s.kind === 'introduce' ? [s.itemId] : []))]);
    for (const id of plan.newItemIds) expect(taught.has(id), id).toBe(true);
    expect(plan.estimatedMinutes).toBeGreaterThanOrEqual(3);
    expect(plan.estimatedMinutes).toBeLessThanOrEqual(12);
  });

  it('follows the authored teaching order: the very first lesson opens the introduction', () => {
    const plan = planLesson({ content, mode: 'normal', schedule: [] });
    expect(plan.newItemIds).toContain('v:hajimemashite');
  });

  it('every planned exercise task is buildable from content', async () => {
    const { buildExercise } = await import('../exercises');
    for (const mode of ['low_energy', 'normal', 'deep_dive'] as const) {
      const plan = planLesson({ content, mode, schedule: [] });
      for (const s of plan.steps) {
        if (s.kind !== 'exercise') continue;
        expect(buildExercise(s.task, { content }), `${mode} ${s.task.itemId}/${s.task.skill}`).not.toBeNull();
      }
    }
  });

  it('low energy is tiny: one new item, no production', () => {
    const plan = planLesson({ content, mode: 'low_energy', schedule: [] });
    expect(plan.newItemIds).toHaveLength(1);
    expect(plan.steps.some((s) => s.kind === 'produce')).toBe(false);
    expect(plan.estimatedMinutes).toBeLessThanOrEqual(4);
  });

  it('low energy with reviews waiting does at most three reviews and nothing new', () => {
    const plan = planLesson({ content, mode: 'low_energy', schedule: [], dueTasks: due(40) });
    expect(plan.newItemIds).toEqual([]);
    expect(plan.steps).toEqual([{ kind: 'review', tasks: due(3) }]);
  });

  it('never dumps a backlog: deep dive caps folded-in reviews', () => {
    const plan = planLesson({ content, mode: 'deep_dive', schedule: [], dueTasks: due(200) });
    const review = plan.steps.find((s) => s.kind === 'review');
    expect(review && review.kind === 'review' ? review.tasks.length : 0).toBeLessThanOrEqual(15);
  });

  it('does not re-introduce items already in the schedule', () => {
    const first = planLesson({ content, mode: 'normal', schedule: [] });
    const second = planLesson({ content, mode: 'normal', schedule: first.newItemIds.map(row) });
    for (const id of second.newItemIds) expect(first.newItemIds).not.toContain(id);
  });

  it('reports exhaustion honestly when nothing is left', () => {
    const everything = [...content.vocab.keys(), ...content.grammar.keys()].map(row);
    const plan = planLesson({ content, mode: 'normal', schedule: everything });
    expect(plan.curriculumExhausted).toBe(true);
    expect(plan.steps).toEqual([]);
  });
});

describe('pickEncounterSentences', () => {
  it('returns sentences that contain a new item', () => {
    const plan = planLesson({ content, mode: 'normal', schedule: [] });
    const picks = pickEncounterSentences(content, plan.newItemIds, new Set(), 2);
    expect(picks.length).toBeGreaterThan(0);
    for (const s of picks) expect([...s.vocabIds, ...s.grammarIds].some((x) => plan.newItemIds.includes(x))).toBe(true);
  });
});

describe('media clips in lessons', () => {
  const seg = (idx: number, start: number, end: number, text: string, vocab: (string | null)[]) => ({
    idx, start_ms: start, end_ms: end, text,
    tokens: vocab.map((v, i) => ({ surface: `${text}-${i}`, ...(v ? { vocabId: v } : {}) })),
  });

  it('builds the scene around a clip that contains a new word', async () => {
    const { pickLessonClip } = await import('./lesson');
    const first = planLesson({ content, mode: 'normal', schedule: [] });
    const target = first.newItemIds.find((id) => id.startsWith('v:'))!;
    const media = [{
      mediaId: 'm1',
      segments: [
        seg(0, 0, 3000, 'no target here', [null, null]),
        seg(1, 10_000, 13_000, 'has the target', [target, null]),
        seg(2, 20_000, 23_000, 'target but crowded', [target, null, null, null, null, null, null]),
      ],
    }];
    const clip = pickLessonClip(media, first.newItemIds, new Set());
    expect(clip).toMatchObject({ mediaId: 'm1', segmentIdxs: [1], start_ms: 10_000, end_ms: 13_000, newItemIds: [target], otherUnknown: 1 });

    const plan = planLesson({ content, mode: 'normal', schedule: [], media });
    expect(plan.steps[0]).toMatchObject({ kind: 'scene', anchor: { kind: 'clip', clip: { mediaId: 'm1' } } });
    expect(plan.steps[0]).toMatchObject({ newItemIds: [target] });
    expect(plan.steps.at(-1)).toMatchObject({ kind: 'relisten', anchor: { kind: 'clip' } });
  });

  it('falls back to example sentences when no clip fits', () => {
    const media = [{ mediaId: 'm1', segments: [seg(0, 0, 3000, 'nothing useful', [null])] }];
    const plan = planLesson({ content, mode: 'normal', schedule: [], media });
    expect(plan.steps[0]).toMatchObject({ kind: 'scene', anchor: { kind: 'sentence' } });
  });

  it('ignores clips that are too long or have too many unknown words', async () => {
    const { pickLessonClip } = await import('./lesson');
    const media = [{ mediaId: 'm1', segments: [seg(0, 0, 30_000, 'long', ['v:x', null])] }];
    expect(pickLessonClip(media, ['v:x'], new Set())).toBeNull();
  });
});

describe('ear training and gap-fills in the plan', () => {
  const lineSeg = (idx: number, vocab: string, extra: (string | null)[] = []) => ({
    idx, start_ms: idx * 10_000, end_ms: idx * 10_000 + 2500, text: `line ${idx}`, translation: `en ${idx}`,
    tokens: [{ surface: `w${idx}`, vocabId: vocab }, ...extra.map((v, i) => ({ surface: `x${idx}-${i}`, ...(v ? { vocabId: v } : {}) }))],
  });

  it('uses other real lines with the new words, never the anchor', () => {
    const first = planLesson({ content, mode: 'normal', schedule: [] });
    const target = first.newItemIds.find((id) => id.startsWith('v:'))!;
    const media = [
      { mediaId: 'm1', playable: true, segments: Array.from({ length: 8 }, (_, i) => lineSeg(i, target)) },
      { mediaId: 'm2', playable: true, segments: Array.from({ length: 4 }, (_, i) => lineSeg(i, target)) },
    ];
    const plan = planLesson({ content, mode: 'normal', schedule: [], media });
    const scene = plan.steps[0]!;
    expect(scene.kind).toBe('scene');
    const anchor = scene.kind === 'scene' && scene.anchor.kind === 'clip' ? scene.anchor.clip : null;
    const ear = plan.steps.find((s) => s.kind === 'ear');
    expect(ear && ear.kind === 'ear' ? ear.lines.length : 0).toBe(6);
    if (ear?.kind === 'ear') {
      for (const l of ear.lines) expect(anchor && l.mediaId === anchor.mediaId && anchor.segmentIdxs.includes(l.idx)).toBeFalsy();
      expect(new Set(ear.lines.map((l) => l.mediaId)).size).toBe(2); // more than one episode
    }
    const cloze = plan.steps.find((s) => s.kind === 'cloze');
    expect(cloze?.kind === 'cloze' && cloze.tasks.length).toBeGreaterThan(0);
    const produce = plan.steps.find((s) => s.kind === 'produce');
    expect(produce?.kind === 'produce' && produce.modelLines?.length).toBeGreaterThan(0);
  });
});

describe('sceneFragmentPenalty', () => {
  it('prefers whole utterances over scraps', async () => {
    const { sceneFragmentPenalty } = await import('./lesson');
    expect(sceneFragmentPenalty('笹子さんは', 1200)).toBe(3);
    expect(sceneFragmentPenalty('笹子さんは？', 2500)).toBe(0);
    expect(sceneFragmentPenalty('いらっしゃいませ！', 2500)).toBe(0);
    expect(sceneFragmentPenalty('そうだね', 1500)).toBe(1);
  });
});
