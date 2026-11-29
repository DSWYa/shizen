import { useEffect } from 'react';
import type { Grade } from '@shizen/engine';
import type { IntervalPreview } from '@shizen/engine/reviews/index';

const GRADE_META: { grade: Grade; key: string; label: string; tone: string }[] = [
  { grade: 'again', key: '1', label: 'Again', tone: 'border-rose-400/40 hover:bg-rose-400/10' },
  { grade: 'hard', key: '2', label: 'Hard', tone: 'border-amber-300/40 hover:bg-amber-300/10' },
  { grade: 'good', key: '3', label: 'Good', tone: 'border-violet-400/50 hover:bg-violet-400/15' },
  { grade: 'easy', key: '4', label: 'Easy', tone: 'border-emerald-300/40 hover:bg-emerald-300/10' },
];

export function isTypingTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  return t.isContentEditable || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT';
}

export interface GradeButtonsProps {
  previews: Record<Grade, IntervalPreview>;
  onGrade: (g: Grade) => void;
  /** Grades not allowed (e.g. good/easy after a hint). */
  disabled?: ReadonlySet<Grade>;
  suggested?: Grade;
  busy?: boolean;
}

/** Four big buttons with next-interval previews. Keys 1–4 on desktop. */
export function GradeButtons({ previews, onGrade, disabled, suggested, busy }: GradeButtonsProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (busy || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      const meta = GRADE_META.find((m) => m.key === e.key);
      if (meta && !disabled?.has(meta.grade)) {
        e.preventDefault();
        onGrade(meta.grade);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onGrade, disabled, busy]);

  return (
    <div role="group" aria-label="How well did you remember?" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {GRADE_META.map(({ grade, key, label, tone }) => {
        const off = busy || disabled?.has(grade);
        return (
          <button
            key={grade}
            type="button"
            disabled={off}
            onClick={() => onGrade(grade)}
            aria-keyshortcuts={key}
            className={`flex min-h-16 flex-col items-center justify-center rounded-2xl border bg-white/5 px-3 py-3 text-base font-medium transition disabled:cursor-not-allowed disabled:opacity-35 ${tone} ${suggested === grade ? 'ring-2 ring-violet-400' : ''}`}
          >
            <span>{label}</span>
            <span className="text-xs font-normal opacity-60">
              {previews[grade].label}
              <span className="ml-1 hidden rounded border border-white/15 px-1 sm:inline">{key}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
