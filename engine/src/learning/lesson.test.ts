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
  it('starts a brand-new learner on the first milestone with encounter → introduce → practice → produce', () => {
    const plan = planLesson({ content, mode: 'normal', schedule: [] });
    expect(plan.milestoneId).toBe(content.milestonesInOrder[0]!.id);
    expect(plan.newItemIds.length).toBeGreaterThanOrEqual(1);
    expect(plan.newItemIds.length).toBeLessThanOrEqual(3);
    expect(plan.newItemIds.filter((id) => id.startsWith('g:')).length).toBeLessThanOrEqual(1);
    const kinds = plan.steps.map((s) => s.kind);
    expect(kinds[0]).toBe('encounter');
    expect(kinds.indexOf('introduce')).toBeLessThan(kinds.indexOf('exercise'));
    expect(kinds.at(-1)).toBe('produce');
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

  it('replaces the first encounter with a clip that contains a new word', async () => {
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
    expect(plan.steps[0]).toMatchObject({ kind: 'clip', clip: { mediaId: 'm1' } });
    expect(plan.steps.filter((s) => s.kind === 'encounter')).toHaveLength(0);
  });

  it('falls back to example sentences when no clip fits', () => {
    const media = [{ mediaId: 'm1', segments: [seg(0, 0, 3000, 'nothing useful', [null])] }];
    const plan = planLesson({ content, mode: 'normal', schedule: [], media });
    expect(plan.steps[0]?.kind).toBe('encounter');
  });

  it('ignores clips that are too long or have too many unknown words', async () => {
    const { pickLessonClip } = await import('./lesson');
    const media = [{ mediaId: 'm1', segments: [seg(0, 0, 30_000, 'long', ['v:x', null])] }];
    expect(pickLessonClip(media, ['v:x'], new Set())).toBeNull();
  });
});
