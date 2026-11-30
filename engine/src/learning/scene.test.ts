import { describe, expect, it } from 'vitest';
import { content } from '../content';
import type { SentenceToken } from '../types';
import { functionWord } from './function-words';
import { breakdownRows, buildCloze, grammarInLine, pickEarLines, type SceneMediaSource } from './scene';

const vocabIds = [...content.vocab.keys()];
const nouns = vocabIds.filter((id) => content.vocab.get(id)!.pos?.startsWith('noun'));
const [A, B, C] = nouns as [string, string, string];

const tok = (surface: string, vocabId?: string, extra: Partial<SentenceToken> = {}): SentenceToken => ({ surface, ...(vocabId ? { vocabId } : {}), ...extra });

describe('functionWord', () => {
  it('explains particles and endings, with register', () => {
    expect(functionWord('は')?.uses[0]).toMatch(/topic/);
    expect(functionWord('ぞ')?.registers).toContain('rough');
    expect(functionWord('よー')).toEqual(functionWord('よ'));
    expect(functionWord('ラーメン')).toBeNull();
  });
  it('points only at grammar points that exist', () => {
    for (const s of ['は', 'が', 'を', 'に', 'で', 'よ', 'ね', 'って', 'けど', 'た', 'ない', 'ん']) {
      const g = functionWord(s)?.grammarId;
      if (g) expect(content.grammar.has(g), `${s} → ${g}`).toBe(true);
    }
  });
});

describe('breakdownRows', () => {
  it('has a row for every word: course words, particles, dictionary words and the rest', () => {
    const rows = breakdownRows(
      [tok(content.vocab.get(A)!.written, A), tok('は'), tok('猫', undefined, { reading: 'ねこ', gloss: { id: '1', w: '猫', r: 'ねこ', m: ['cat'] } }), tok('ぴょん'), tok('！')],
      content,
      new Set(),
      new Set([A]),
    );
    expect(rows.map((r) => r.kind)).toEqual(['vocab', 'grammar-word', 'gloss', 'other']);
    expect(rows[0]).toMatchObject({ isNew: true, known: false });
    expect(rows[2]).toMatchObject({ reading: 'ねこ' });
  });
});

describe('grammarInLine', () => {
  it('finds curriculum grammar from authored links and from endings', () => {
    expect(grammarInLine([tok('そう'), tok('だ'), tok('よ')], content)).toEqual(['g:plain-nonpast', 'g:yo-ne']);
    expect(grammarInLine([tok('x', undefined, { grammarIds: ['g:mo-also'] })], content)).toEqual(['g:mo-also']);
  });
});

describe('pickEarLines', () => {
  const seg = (idx: number, ids: (string | null)[], dur = 2500, text = `line ${idx}`) => ({
    idx, start_ms: idx * 10_000, end_ms: idx * 10_000 + dur, text,
    tokens: ids.map((v, i) => tok(`${text}-${i}`, v ?? undefined)),
  });
  const sources: SceneMediaSource[] = [
    { mediaId: 'ep1', playable: true, segments: [seg(0, [A]), seg(1, [A, null, null]), seg(2, [B]), seg(3, [A], 20_000), seg(4, [A])] },
    { mediaId: 'ep2', playable: true, segments: [seg(0, [A], 2500, 'other ep'), seg(1, [B], 2500, 'other b')] },
    { mediaId: 'ep3', playable: false, segments: [seg(0, [C], 2500, 'silent')] },
  ];

  it('skips the anchor and too-long lines, spreads targets and episodes, and puts playable lines first', () => {
    const lines = pickEarLines(sources, [A, B, C], new Set(), { exclude: { mediaId: 'ep1', idxs: [0] }, limit: 5 });
    expect(lines.some((l) => l.mediaId === 'ep1' && (l.idx === 0 || l.idx === 3))).toBe(false);
    expect(new Set(lines.flatMap((l) => l.targetIds))).toEqual(new Set([A, B, C]));
    expect(new Set(lines.map((l) => l.mediaId)).size).toBe(3);
    expect(lines.at(-1)!.playable).toBe(false);
    const firstA = lines.find((l) => l.targetIds.includes(A))!;
    expect(firstA.otherUnknown).toBe(0); // easy lines first
  });

  it('respects the limit and the unknown-word cap', () => {
    expect(pickEarLines(sources, [A], new Set(), { limit: 2 })).toHaveLength(2);
    expect(pickEarLines(sources, [A], new Set(), { maxOtherUnknown: 0 }).every((l) => l.otherUnknown === 0)).toBe(true);
  });
});

describe('buildCloze', () => {
  const line = {
    mediaId: 'ep1', idx: 1, start_ms: 0, end_ms: 2000, text: 'Xを', translation: null,
    tokens: [tok(content.vocab.get(A)!.written, A), tok('を')], targetIds: [A], otherUnknown: 0, playable: true,
  };
  it('cuts the target out of a real line and offers plausible choices', () => {
    const task = buildCloze(line, A, content, [A, B, C])!;
    expect(task.before).toBe('');
    expect(task.gap).toBe(content.vocab.get(A)!.written);
    expect(task.after).toBe('を');
    expect(task.options.map((o) => o.id).sort()).toEqual([A, B, C].sort());
  });
  it('needs at least one distractor', () => {
    expect(buildCloze(line, A, content, [A])).toBeNull();
  });
});
