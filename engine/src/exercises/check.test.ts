import { describe, expect, it } from 'vitest';
import { content } from '../content';
import type { Exercise, Skill } from '../types';
import { buildExercise } from './build';
import { canAutoCheck, checkAnswer, checkScenarioResponse } from './check';
import { align, editDistance, foldLongVowels, normalizeEnglish, normalizeSurface, toComparableKana } from './normalize';

const build = (itemId: string, skill: Skill, extra = {}) =>
  buildExercise({ itemId, skill, reason: 'due', priority: 1 }, { content, ...extra })!;
const withSentence = (itemId: string, skill: Skill, sentenceId: string, preferType?: Exercise['type']) => {
  const others = content.sentencesByItem.get(itemId)!.map((s) => s.id).filter((id) => id !== sentenceId);
  return build(itemId, skill, { recentSentenceIds: others, ...(preferType ? { preferType } : {}) });
};
const check = (e: Exercise, input: string) => checkAnswer(e, input, { content });

describe('normalisation', () => {
  it('handles width, punctuation, katakana and romaji', () => {
    expect(normalizeSurface('ｺｰﾋｰ、ください！')).toBe('コーヒーください');
    expect(normalizeSurface('ＭサイズでＯＫ。')).toBe('mサイズでok');
    expect(toComparableKana('コーヒー')).toBe('こーひー');
    expect(toComparableKana('ko-hi-')).toBe('こーひー');
    expect(toComparableKana('kaado de onegaishimasu')).toBe('かあどでおねがいします');
    expect(toComparableKana('お会計', new Map([['お会計', 'おかいけい']]))).toBe('おかいけい');
    expect(foldLongVowels('こーひー')).toBe('こおひい');
    expect(editDistance('ねこ', 'ねご')).toBe(1);
    expect(normalizeEnglish('To eat (food)')).toBe('eat');
    expect(align('あい', 'あう').map((o) => o.op)).toEqual(['match', 'sub']);
  });
});

describe('checkAnswer: Japanese production', () => {
  const coffee = build('v:koohii', 'written_production'); // cloze: ＿＿を二つお願いします。

  it('accepts exact, kana, romaji and long-vowel variants', () => {
    for (const input of ['コーヒー', 'こーひー', 'koohii', 'ko-hi-', 'ｺｰﾋｰ', ' コーヒー。']) {
      expect(check(coffee, input), input).toMatchObject({ correct: true, suggestedGrade: 'good' });
    }
  });

  it('accepts kanji or kana for kanji words, and alternates', () => {
    const e = build('v:manga', 'recall');
    for (const input of ['漫画', 'まんが', 'マンガ', 'manga']) expect(check(e, input).correct, input).toBe(true);
    const w = build('v:wakarimashita', 'recall');
    expect(check(w, '分かりました').correct).toBe(true);
  });

  it('treats a one-character slip in a longer word as a typo', () => {
    const r = check(coffee, 'コーヒ');
    expect(r).toMatchObject({ correct: true, suggestedGrade: 'hard' });
    expect(r.errors[0]!.category).toBe('typo');
    // Short words: one wrong character is a different word, not a typo.
    const water = build('v:mizu', 'recall');
    expect(check(water, 'みそ').correct).toBe(false);
  });

  it('detects conjugation errors on the right word', () => {
    const r = check(build('v:wakarimashita', 'recall'), 'わかります');
    expect(r.correct).toBe(false);
    expect(r.errors[0]!.category).toBe('conjugation');
  });

  it('flags a wrong word as vocabulary', () => {
    const r = check(coffee, 'おちゃ');
    expect(r).toMatchObject({ correct: false, suggestedGrade: 'again' });
    expect(r.errors[0]!.category).toBe('vocabulary');
  });

  it('localises a particle mistake without failing the whole sentence', () => {
    const e = withSentence('g:counter-tsu', 'written_production', 's:food-033', 'translate_en_ja'); // ラーメンを一つください。
    expect(e.sentence!.id).toBe('s:food-033');
    const r = check(e, 'ラーメンは一つください');
    expect(r.correct).toBe(false);
    expect(r.suggestedGrade).toBe('hard');
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0]).toMatchObject({ category: 'particle', span: [4, 5] });
    expect(r.errors[0]!.note).toContain('を');
  });

  it('accepts dropped を and ください/お願いします swaps in requests', () => {
    const e = withSentence('g:counter-tsu', 'written_production', 's:food-033', 'translate_en_ja');
    for (const input of ['ラーメン一つください', 'ラーメンを一つお願いします', 'らーめんをひとつください', 'raamen wo hitotsu kudasai']) {
      expect(check(e, input).correct, input).toBe(true);
    }
  });

  it('reports an extra particle as a particle error', () => {
    const e = withSentence('g:wo-kudasai', 'written_production', 's:food-020', 'translate_en_ja'); // これください。
    expect(check(e, 'これをください').correct).toBe(true);
    const r = check(e, 'これがください');
    expect(r.correct).toBe(false);
    expect(r.errors).toEqual([expect.objectContaining({ category: 'particle' })]);
  });

  it('missing the tested item itself is a fail; missing another part is hard', () => {
    const e = withSentence('g:counter-tsu', 'written_production', 's:food-033', 'translate_en_ja');
    expect(check(e, 'ラーメンを二つください').suggestedGrade).toBe('again'); // 二つ is the counter being tested
    const x = withSentence('g:x-wa-y-desu', 'written_production', 's:greet-006', 'translate_en_ja'); // こんばんは、スミスです。
    const r = check(x, 'スミスです');
    expect(r).toMatchObject({ correct: false, suggestedGrade: 'hard' });
    expect(r.errors[0]).toMatchObject({ category: 'vocabulary', span: [0, 5] });
  });

  it('treats a dropped です as a casual-register note, not an error', () => {
    const e = withSentence('g:ga-suki-desu', 'written_production', 's:intro-037', 'translate_en_ja'); // アニメが好きです。
    const r = check(e, 'アニメが好き');
    expect(r.correct).toBe(true);
    expect(r.errors[0]!.category).toBe('register');
    const q = withSentence('g:ka-question', 'written_production', 's:intro-032', 'translate_en_ja'); // 学生ですか？
    expect(check(q, '学生？')).toMatchObject({ correct: true, errors: [expect.objectContaining({ category: 'register' })] });
  });

  it('reads kanji in the input through the sentence and content lexicon', () => {
    const e = withSentence('v:okaikei-onegaishimasu', 'written_production', 's:pay-001', 'translate_en_ja');
    expect(check(e, 'すみません、おかいけいおねがいします').correct).toBe(true);
    expect(check(e, 'すみません、お会計をお願いします').correct).toBe(true); // listed alternate
    expect(check(e, 'sumimasen okaikei onegaishimasu').correct).toBe(true);
  });

  it('grammar cloze: particle answers', () => {
    const e = build('g:ga-suki-desu', 'grammar_application');
    expect(check(e, 'が').correct).toBe(true);
    const r = check(e, 'は');
    expect(r).toMatchObject({ correct: false, suggestedGrade: 'again' });
    expect(r.errors[0]).toMatchObject({ category: 'particle' });
  });

  it('kanji reading answers', () => {
    const e = build('v:shigoto', 'reading', { readingRecalls: 8 });
    expect(check(e, 'しごと').correct).toBe(true);
    expect(check(e, 'shigoto').correct).toBe(true);
    expect(check(e, 'じごと').errors[0]!.category).toBe('kanji_reading');
  });

  it('empty input is never correct', () => {
    expect(check(coffee, '  。')).toMatchObject({ correct: false, suggestedGrade: 'again' });
  });
});

describe('checkAnswer: kana and English', () => {
  it('handwriting look-alikes are kana_shape errors', () => {
    const e = build('kana:ぬ', 'handwriting');
    expect(check(e, 'ぬ').correct).toBe(true);
    expect(check(e, 'め').errors[0]!.category).toBe('kana_shape');
    const s = build('kana:シ', 'handwriting');
    expect(check(s, 'ツ').errors[0]!.category).toBe('kana_shape');
  });

  it('kana romaji accepts other romanisations', () => {
    const e = build('kana:し', 'reading');
    expect(check(e, 'shi').correct).toBe(true);
    expect(check(e, 'SI').correct).toBe(true);
    expect(check(e, 'chi').correct).toBe(false);
    expect(check(build('kana:を', 'reading'), 'o').correct).toBe(true);
  });

  it('English meanings: lenient matching, typos, and wrong answers', () => {
    const e = build('v:sumimasen', 'recall', { preferType: 'meaning_recall' });
    expect(e.type).toBe('meaning_recall');
    for (const input of ['excuse me', 'Sorry', 'thank you', 'Excuse me!']) expect(check(e, input).correct, input).toBe(true);
    expect(check(e, 'excuze me')).toMatchObject({ correct: true, suggestedGrade: 'hard' });
    expect(check(e, 'goodbye')).toMatchObject({ correct: false, suggestedGrade: 'again' });
    const verb = build('v:wakarimasen', 'recall', { preferType: 'meaning_recall' });
    expect(check(verb, "I don't understand").correct).toBe(true);
  });

  it('self-graded exercises cannot be auto-checked', () => {
    const e = build('v:raamen', 'listening');
    expect(canAutoCheck(e)).toBe(false);
    expect(check(e, 'ramen')).toEqual({ correct: false, suggestedGrade: 'good', errors: [] });
  });
});

describe('checkScenarioResponse', () => {
  const sc = (id: string) => content.scenarios.get(id)!;

  it('fills slots like {name} and {country}', () => {
    const [, greet, , from] = sc('sc:first-meeting').turns;
    const r = checkScenarioResponse(greet!, 'はじめまして。ジョーイです。', { content });
    expect(r.matchedIndex).toBe(0);
    expect(checkScenarioResponse(from!, 'イギリスから来ました', { content }).matchedIndex).toBe(0);
    expect(checkScenarioResponse(from!, 'カナダ出身です。', { content }).matchedIndex).toBe(2);
  });

  it('accepts any of several valid recommendation questions and explains the difference', () => {
    const ask = sc('sc:asking-recommendation').turns[2]!;
    const inputs = ['おすすめは何ですか', '何がおすすめですか？', 'おすすめを教えてください', 'osusume wa nan desu ka'];
    const hits = inputs.map((i) => checkScenarioResponse(ask, i, { content }));
    for (const h of hits) expect(h.matchedIndex).not.toBeNull();
    expect(new Set(hits.map((h) => h.matchedIndex)).size).toBe(3); // romaji matches the first
    expect(hits[1]!.note).toContain('が');
  });

  it('gives component feedback when nothing matches', () => {
    const order = sc('sc:ramen-shop').turns.find((t) => t.en.startsWith('Order one ramen'))!;
    const r = checkScenarioResponse(order, 'ラーメンは一つ、大盛りでお願いします', { content });
    expect(r.matchedIndex).toBeNull();
    expect(r.check).toMatchObject({ correct: false, suggestedGrade: 'hard' });
    expect(r.check.errors).toEqual([expect.objectContaining({ category: 'particle' })]);
    const hello = sc('sc:first-meeting').turns[1]!;
    expect(checkScenarioResponse(hello, 'konnichiwa', { content }).matchedIndex).toBeNull();
  });
});

describe('alignment artifacts', () => {
  it('does not call a correctly written word a typo when a neighbour is missing', async () => {
    const { content } = await import('../content');
    const { checkScenarioResponse } = await import('./check');
    const turn = content.scenarios.get('sc:ramen-shop')!.turns[3]!;
    const r = checkScenarioResponse(turn, 'ラーメンをひとつおねがいします', { content });
    expect(r.check.correct).toBe(false);
    expect(r.check.errors.map((e) => e.category)).not.toContain('typo');
    expect(r.check.errors.some((e) => e.note.includes('大盛り'))).toBe(true);
  });
});
