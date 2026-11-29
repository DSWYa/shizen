import { useState } from 'react';
import type { Exercise, Provenance, Register, Sentence } from '@shizen/engine';

const PROVENANCE_LABEL: Record<Provenance, string> = {
  authentic: 'Authentic',
  human: 'Written for SHIZEN',
  generated: 'Generated practice sentence',
};

/** Local stand-in for the design system's ProvenanceBadge (workstream A). */
export function ProvenanceLabel({ sentence }: { sentence: Sentence }) {
  const text =
    sentence.provenance === 'authentic' && sentence.sourceRef
      ? `${PROVENANCE_LABEL.authentic} · ${sentence.sourceRef.label}`
      : PROVENANCE_LABEL[sentence.provenance];
  return (
    <span
      data-testid="provenance"
      title={sentence.provenance === 'generated' ? 'Made for practice. Not a quote from real media.' : undefined}
      className="rounded-full border border-violet-300/30 bg-violet-400/10 px-2 py-0.5 text-xs text-violet-200"
    >
      {text}
    </span>
  );
}

export function RegisterTags({ registers }: { registers: Register[] }) {
  if (!registers.length) return null;
  return (
    <ul aria-label="Register" className="flex flex-wrap gap-1">
      {registers.map((r) => (
        <li key={r} className="rounded-full border border-white/15 px-2 py-0.5 text-xs opacity-80">
          {r}
        </li>
      ))}
    </ul>
  );
}

/** Japanese text with the cloze gap "＿＿" drawn as a visible blank. */
function JaText({ text }: { text: string }) {
  const parts = text.split('＿＿');
  return (
    <p lang="ja" className="text-3xl leading-relaxed">
      {parts.map((p, i) => (
        <span key={i}>
          {p}
          {i < parts.length - 1 && (
            <span aria-label="blank" className="mx-1 inline-block min-w-12 border-b-2 border-violet-400 align-bottom">
              &nbsp;
            </span>
          )}
        </span>
      ))}
    </p>
  );
}

function canSpeak() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

function AudioPrompt({ text, revealed }: { text: string; revealed: boolean }) {
  const [showText, setShowText] = useState(false);
  if (!canSpeak()) {
    return (
      <div className="space-y-2">
        <p className="text-sm opacity-70">Audio playback isn't available in this browser.</p>
        {showText || revealed ? (
          <JaText text={text} />
        ) : (
          <button type="button" className="rounded-xl border border-white/15 px-3 py-2 text-sm" onClick={() => setShowText(true)}>
            Show the text instead
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <button
        type="button"
        className="rounded-xl border border-violet-400/40 bg-violet-400/10 px-4 py-3"
        onClick={() => {
          const u = new SpeechSynthesisUtterance(text);
          u.lang = 'ja-JP';
          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(u);
        }}
      >
        ▶ Play audio <span className="text-xs opacity-60">(device voice)</span>
      </button>
      {revealed && <JaText text={text} />}
    </div>
  );
}

/** The read-only part of an exercise: instruction, prompt and sentence context. */
export function ExercisePrompt({ exercise, revealed }: { exercise: Exercise; revealed: boolean }) {
  const { prompt, sentence } = exercise;
  return (
    <div className="space-y-4">
      <p className="text-sm uppercase tracking-wide text-violet-200/80">{exercise.instruction}</p>
      {prompt.audioText && <AudioPrompt text={prompt.audioText} revealed={revealed} />}
      {prompt.ja && <JaText text={prompt.ja} />}
      {prompt.romaji && <p className="text-sm opacity-60">{prompt.romaji}</p>}
      {prompt.en && <p className="text-lg">{prompt.en}</p>}
      {sentence && (
        <div className="flex flex-wrap items-center gap-2">
          <ProvenanceLabel sentence={sentence} />
          <RegisterTags registers={sentence.registers} />
        </div>
      )}
    </div>
  );
}
