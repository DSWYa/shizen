import type { LessonStep, StudyTask } from '@shizen/engine';

/** The plan's steps, with consecutive practice exercises grouped into one session. */
export type Segment =
  | { kind: 'step'; step: Exclude<LessonStep, { kind: 'exercise' } | { kind: 'review' }> }
  | { kind: 'practice'; tasks: StudyTask[] }
  | { kind: 'review'; tasks: StudyTask[] };

export function segmentPlan(steps: readonly LessonStep[]): Segment[] {
  const out: Segment[] = [];
  for (const s of steps) {
    if (s.kind === 'exercise') {
      const last = out.at(-1);
      if (last?.kind === 'practice') last.tasks.push(s.task);
      else out.push({ kind: 'practice', tasks: [s.task] });
    } else if (s.kind === 'review') out.push({ kind: 'review', tasks: s.tasks });
    else out.push({ kind: 'step', step: s });
  }
  return out;
}
