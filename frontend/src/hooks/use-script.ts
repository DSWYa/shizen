/**
 * Kana first (engine/src/learning/script.ts): how this learner should see each
 * word, from their reading reviews. Words stay in kana until they're read well.
 */
import { createElement, Fragment, type ReactNode } from 'react';
import { learnerText, readingRecalls, tokenPiece, wordPiece, type ReadingRecalls, type ScriptPiece, type ScriptThresholds, type SentenceToken, type VocabularyItem } from '@shizen/engine';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, getCurrentUserId } from '../services/db';
import { usePreferences } from './use-preferences';

const EMPTY: ReadingRecalls = new Map();

export interface Script {
  recalls: ReadingRecalls;
  thresholds: Partial<ScriptThresholds> | null;
  /** One sentence token as this learner should see it. */
  token: (t: Pick<SentenceToken, 'surface' | 'reading' | 'vocabId'>) => ScriptPiece;
  /** A curriculum word (dictionary form) as this learner should see it. */
  word: (v: Pick<VocabularyItem, 'id' | 'written' | 'reading'>) => ScriptPiece;
  /** A whole line as plain text. */
  text: (tokens: readonly Pick<SentenceToken, 'surface' | 'reading' | 'vocabId'>[]) => string;
}

export function makeScript(recalls: ReadingRecalls, thresholds: Partial<ScriptThresholds> | null = null): Script {
  return {
    recalls,
    thresholds,
    token: (t) => tokenPiece(t, recalls, thresholds),
    word: (v) => wordPiece(v, recalls, thresholds),
    text: (tokens) => learnerText(tokens, recalls, thresholds),
  };
}

export function useScript(): Script {
  const rows = useLiveQuery(() => db.review_schedule.where('[user_id+skill]').equals([getCurrentUserId(), 'reading']).toArray(), []);
  const { prefs } = usePreferences();
  const recalls = rows ? readingRecalls(rows) : EMPTY;
  const thresholds = prefs?.script_thresholds ?? null;
  return makeScript(recalls, thresholds);
}

/** Renders a script piece: kana or kanji, with the small ruby line when the stage has one. */
export function renderPiece(p: ScriptPiece, key?: string | number): ReactNode {
  if (!p.ruby) return createElement(Fragment, { key }, p.text);
  return createElement('ruby', { key }, p.text, createElement('rp', null, '('), createElement('rt', { className: 'text-[0.55em] text-washi-400' }, p.ruby), createElement('rp', null, ')'));
}
