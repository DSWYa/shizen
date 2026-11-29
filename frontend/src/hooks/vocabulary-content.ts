import type { VocabularyItem } from '@shizen/engine';
import { content } from '@shizen/engine/content';

/** Curriculum lookup for vocabulary rows (bundled content/vocabulary.json). */
export function lookupVocabulary(itemId: string): VocabularyItem | undefined {
  return content.vocab.get(itemId);
}

/** Display name for a milestone id, falling back to the id. */
export function milestoneTitle(milestoneId: string): string {
  return content.milestones.get(milestoneId)?.title ?? milestoneId;
}
