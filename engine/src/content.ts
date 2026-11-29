/**
 * Bundled SHIZEN curriculum content (static JSON in /content).
 *
 * Imports JSON directly, which works in Vite and Vitest. TypeScript consumers
 * need `resolveJsonModule: true`. Import from `@shizen/engine/content`; the
 * main engine barrel deliberately does not re-export this module so it stays
 * JSON-free. Pure helpers (indexing, validation) live in `./content-index.ts`.
 */
import kanaJson from '../../content/kana.json';
import kanjiJson from '../../content/kanji.json';
import vocabularyJson from '../../content/vocabulary.json';
import grammarJson from '../../content/grammar.json';
import sentencesJson from '../../content/sentences.json';
import milestonesJson from '../../content/milestones.json';
import scenariosJson from '../../content/scenarios.json';
import { buildContentIndex, validateContent as validateBundle, type ContentBundle, type ContentIndex, type ContentIssue } from './content-index';
import type { GrammarPoint, KanaInfo, KanjiInfo, Milestone, Scenario, Sentence, VocabularyItem } from './types';

export * from './content-index';

/** The raw bundled content. Shape is guaranteed by `validateContent()` (run in tests). */
export const contentBundle: ContentBundle = {
  kana: kanaJson as unknown as KanaInfo[],
  kanji: kanjiJson as unknown as KanjiInfo[],
  vocabulary: vocabularyJson as unknown as VocabularyItem[],
  grammar: grammarJson as unknown as GrammarPoint[],
  sentences: sentencesJson as unknown as Sentence[],
  milestones: milestonesJson as unknown as Milestone[],
  scenarios: scenariosJson as unknown as Scenario[],
};

/** Indexed bundled content: lookups by id, milestone, topic, item -> sentences. */
export const content: ContentIndex = buildContentIndex(contentBundle);

/** Validate a bundle (defaults to the bundled content). */
export function validateContent(bundle: ContentBundle = contentBundle): ContentIssue[] {
  return validateBundle(bundle);
}
