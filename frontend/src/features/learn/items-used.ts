import { content } from '@shizen/engine/content';

/** Which target items appear in the learner's text (written form, reading or alternate). */
export function itemsUsed(text: string, itemIds: string[]): string[] {
  const t = text.normalize('NFKC');
  return itemIds.filter((id) => {
    const v = content.vocab.get(id);
    if (v) return [v.written, v.reading, ...(v.alternates ?? [])].some((f) => f && t.includes(f.normalize('NFKC')));
    const g = content.grammar.get(id);
    if (g) {
      // Look for the fixed part of the pattern (e.g. "です" in "XはYです").
      const fixed = g.pattern.normalize('NFKC').replace(/[A-Za-z0-9～〜…\s()（）／/.]+/g, ' ').split(' ').filter((p) => p.length >= 1);
      return fixed.length > 0 && fixed.every((p) => t.includes(p));
    }
    return false;
  });
}
