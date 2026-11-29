import type { VocabularyItem } from '@shizen/engine';

/**
 * Curriculum lookup for vocabulary rows. Workstream B is building `content/`;
 * until it is wired in, this returns undefined and screens fall back to the
 * item id. Integration point: replace the body with a lookup into the bundled
 * vocabulary index (e.g. a Map<string, VocabularyItem> built once).
 */
export function lookupVocabulary(_itemId: string): VocabularyItem | undefined {
  return undefined;
}
