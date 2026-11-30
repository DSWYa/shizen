import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { AnswerCheck, ErrorCategory, Exercise, Grade } from '@shizen/engine';
import { capGradeForHint, type IntervalPreview } from '@shizen/engine/reviews/index';
import { ExercisePrompt } from './ExercisePrompt';
import { GradeButtons, isTypingTarget } from './GradeButtons';
import { useScript } from '../../hooks/use-script';

const HAS_KANJI = /[㐀-䶿一-鿿々]/;

export interface ReviewOutcome {
  grade: Grade;
  hinted: boolean;
  errors: ErrorCategory[];
}

export interface ReviewCardProps {
  exercise: Exercise;
  previews: Record<Grade, IntervalPreview>;
  check: (exercise: Exercise, input: string) => AnswerCheck;
  onDone: (outcome: ReviewOutcome) => void;
  busy?: boolean;
}

const HINT_LOCKED = new Set<Grade>(['good', 'easy']);

/** One exercise: answer (or attempt), check or reveal, then grade. */
export function ReviewCard({ exercise, previews, check, onDone, busy }: ReviewCardProps) {
  // Kana first: while the word is still shown in kana, show its answers in kana too.
  const script = useScript();
  const kanaAnswers = exercise.answers.filter((a) => !HAS_KANJI.test(a));
  const shownAnswers = (exercise.scriptStage === 'kana' || exercise.scriptStage === 'kana_kanji') && kanaAnswers.length > 0 ? kanaAnswers : exercise.answers;
  const grading = exercise.grading !== 'self' && exercise.answers.length === 0 ? 'self' : exercise.grading;
  const [input, setInput] = useState('');
  const [hinted, setHinted] = useState(false);
  const [result, setResult] = useState<AnswerCheck | null>(null);
  const [revealed, setRevealed] = useState(false);
  const composing = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const done = result !== null || revealed;
  const errors = useMemo(() => [...new Set(result?.errors.map((e) => e.category) ?? [])], [result]);
  const suggested = result ? capGradeForHint(result.suggestedGrade, hinted) : undefined;

  const submit = () => {
    if (done || busy) return;
    if (grading === 'self') {
      setRevealed(true);
      return;
    }
    if (!input.trim()) return;
    setResult(check(exercise, input));
  };

  const giveUp = () => setResult({ correct: false, suggestedGrade: 'again', errors: [] });

  const finish = (grade: Grade) => onDone({ grade: capGradeForHint(grade, hinted), hinted, errors });

  const onInputKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    // IME: Enter while composing confirms the conversion; never submit then.
    if (e.nativeEvent.isComposing || composing.current || e.keyCode === 229) return;
    e.preventDefault();
    submit();
  };

  // Desktop: Space/Enter reveals for self-graded cards; Enter continues on auto cards.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (busy || e.isComposing || isTypingTarget(e.target)) return;
      if (!done && grading === 'self' && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        setRevealed(true);
      } else if (done && grading === 'auto' && e.key === 'Enter' && suggested) {
        e.preventDefault();
        onDone({ grade: suggested, hinted, errors });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, done, grading, suggested, hinted, errors, onDone]);

  // Move focus off the input once answered so 1–4 shortcuts work immediately.
  useEffect(() => {
    if (done && document.activeElement === inputRef.current) inputRef.current?.blur();
  }, [done]);

  return (
    <article aria-label="Review exercise" className="space-y-6 rounded-3xl border border-white/10 bg-white/[0.03] p-5 sm:p-8">
      <ExercisePrompt exercise={exercise} revealed={done} />

      {hinted && exercise.hint && (
        <p className="rounded-xl bg-amber-300/10 px-3 py-2 text-sm">
          <span className="font-medium">Hint:</span> {exercise.hint}
          <span className="block text-xs opacity-70">Hints are fine. This one counts as Hard at most.</span>
        </p>
      )}

      {!done && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label className="block">
            <span className="sr-only">{grading === 'self' ? 'Your attempt (optional)' : 'Your answer'}</span>
            <input
              ref={inputRef}
              lang="ja"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onCompositionStart={() => (composing.current = true)}
              onCompositionEnd={() => (composing.current = false)}
              onKeyDown={onInputKey}
              placeholder={grading === 'self' ? 'Say or type it to yourself (optional)' : 'Type your answer (日本語 OK)'}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="done"
              autoFocus
              className="w-full rounded-2xl border border-white/15 bg-black/30 px-4 py-4 text-xl outline-none focus:border-violet-400"
            />
          </label>
          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={busy || (grading !== 'self' && !input.trim())}
              className="min-h-12 flex-1 rounded-2xl bg-violet-500 px-5 py-3 font-medium text-white disabled:opacity-40 sm:flex-none"
            >
              {grading === 'self' ? 'Reveal answer' : 'Check'}
            </button>
            {grading !== 'self' && (
              <button type="button" onClick={giveUp} className="min-h-12 rounded-2xl border border-white/15 px-4 py-3 text-sm">
                Show answer
              </button>
            )}
            {exercise.hint && !hinted && (
              <button type="button" onClick={() => setHinted(true)} className="min-h-12 rounded-2xl border border-white/15 px-4 py-3 text-sm">
                Show hint
              </button>
            )}
          </div>
        </form>
      )}

      {done && (
        <section aria-label="Answer" className="space-y-2">
          {result && (
            <p role="status" className={result.correct ? 'text-emerald-300' : 'text-rose-300'}>
              {result.correct ? 'Correct' : input.trim() ? 'Not quite' : 'Here it is'}
            </p>
          )}
          {input.trim() && (
            <p className="text-sm opacity-70">
              You wrote: <span lang="ja">{input}</span>
            </p>
          )}
          {exercise.answers.length > 0 && (
            <p className="text-xl">
              <span className="text-sm opacity-60">Answer: </span>
              <span lang="ja">{shownAnswers.join(' / ')}</span>
            </p>
          )}
          {result?.errors.map((e, i) => (
            <p key={i} className="text-sm opacity-80">
              <span className="rounded bg-white/10 px-1 text-xs">{e.category}</span> {e.note}
            </p>
          ))}
          {exercise.sentence && (
            <div className="space-y-1 border-t border-white/10 pt-2 text-sm">
              <p lang="ja">{script.text(exercise.sentence.tokens)}</p>
              <p className="opacity-70">{exercise.sentence.en}</p>
            </div>
          )}
        </section>
      )}

      {done && grading === 'auto' && suggested && (
        <button
          type="button"
          disabled={busy}
          onClick={() => onDone({ grade: suggested, hinted, errors })}
          className="min-h-14 w-full rounded-2xl bg-violet-500 px-5 py-3 font-medium text-white disabled:opacity-40"
        >
          Continue <span className="text-sm font-normal opacity-80">· next in {previews[suggested].label}</span>
        </button>
      )}

      {done && grading !== 'auto' && (
        <div className="space-y-2">
          <p className="text-sm opacity-70">{grading === 'self' ? 'How well did you remember it?' : 'Adjust the grade if the check got it wrong.'}</p>
          <GradeButtons previews={previews} onGrade={finish} disabled={hinted ? HINT_LOCKED : undefined} suggested={suggested} busy={busy} />
        </div>
      )}
    </article>
  );
}
