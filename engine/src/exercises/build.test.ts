import { describe, expect, it } from 'vitest';
import { content } from '../content';
import type { Skill, StudyTask } from '../types';
import { GAP, answerVariants, buildExercise, chooseExerciseType, makeCloze, selectSentence, type BuildContext } from './build';

const task = (itemId: string, skill: Skill, reason: StudyTask['reason'] = 'due'): StudyTask => ({ itemId, skill, reason, priority: 1 });
const ctx = (over: Partial<BuildContext> = {}): BuildContext => ({ content, ...over });

describe('buildExercise: every requested type', () => {
  it('meaning_recall: Japanese shown, English expected', () => {
    const e = buildExercise(task('v:hajimemashite', 'recall', 'new'), ctx())!;
    expect(e.type).toBe('meaning_recall');
    expect(e.prompt.ja).toBe('はじめまして');
    expect(e.answers).toContain('nice to meet you (first meeting)');
    expect(e.grading).toBe('auto_then_self');
  });

  it('form_recall: English shown, Japanese expected (written, reading and alternates)', () => {
    const e = buildExercise(task('v:manga', 'recall'), ctx())!;
    expect(e.type).toBe('form_recall');
    expect(e.prompt.en).toContain('manga');
    expect(e.answers).toEqual(expect.arrayContaining(['漫画', 'まんが', 'マンガ']));
  });

  it('passive items are recalled for meaning, not produced', () => {
    expect(buildExercise(task('v:irasshaimase', 'recall'), ctx())!.type).toBe('meaning_recall');
  });

  it('cloze_produce: gaps the item in a sentence', () => {
    const e = buildExercise(task('v:koohii', 'written_production'), ctx())!;
    expect(e.type).toBe('cloze_produce');
    expect(e.prompt.ja).toContain(GAP);
    expect(e.prompt.ja).not.toContain('コーヒー');
    expect(e.answers).toEqual(['コーヒー']);
    expect(e.sentence?.vocabIds).toContain('v:koohii');
    expect(e.prompt.en).toBe(e.sentence!.en);
  });

  it('grammar cloze gaps the particle of the pattern', () => {
    const e = buildExercise(task('g:ga-suki-desu', 'grammar_application'), ctx())!;
    expect(e.type).toBe('cloze_produce');
    expect(e.answers).toEqual(['が']);
    expect(e.prompt.ja).toMatch(new RegExp(`${GAP}好き`));
    const de = buildExercise(task('g:de-onegaishimasu', 'grammar_application'), ctx())!;
    expect(de.answers).toEqual(['で']);
  });

  it('translate_en_ja: English prompt, model sentence plus natural variants', () => {
    const e = buildExercise(task('g:counter-tsu', 'written_production'), ctx())!;
    expect(e.type).toBe('translate_en_ja');
    expect(e.prompt.en).toBeTruthy();
    expect(e.answers[0]).toBe(e.sentence!.ja);
  });

  it('expressions are produced as whole sentences', () => {
    expect(buildExercise(task('v:okaikei-onegaishimasu', 'written_production'), ctx())!.type).toBe('translate_en_ja');
  });

  it('read_comprehend and listen_comprehend are self-graded; listening uses audioText', () => {
    const r = buildExercise(task('v:raamen', 'reading'), ctx())!;
    expect(r.type).toBe('read_comprehend');
    expect(r.grading).toBe('self');
    expect(r.answers).toEqual([]);
    const l = buildExercise(task('v:raamen', 'listening'), ctx())!;
    expect(l.type).toBe('listen_comprehend');
    expect(l.prompt.audioText).toBe(l.sentence!.ja);
    expect(l.prompt.ja).toBeUndefined();
  });

  it('kana_handwriting: romaji prompt, kana answer, self-graded', () => {
    const e = buildExercise(task('kana:ぬ', 'handwriting'), ctx())!;
    expect(e).toMatchObject({ type: 'kana_handwriting', prompt: { romaji: 'nu' }, answers: ['ぬ'], grading: 'self', sentence: null });
    expect(e.hint).toContain('め');
    expect(e.id).toBe('kana_handwriting:kana:ぬ:handwriting:');
    const w = buildExercise(task('v:sumimasen', 'handwriting'), ctx())!;
    expect(w).toMatchObject({ type: 'kana_handwriting', prompt: { romaji: 'sumimasen' }, answers: ['すみません'] });
  });

  it('kanji_reading: for vocab at furigana stage and up, and for kanji items via a word', () => {
    expect(buildExercise(task('v:shigoto', 'reading'), ctx({ readingRecalls: 2 }))!.type).toBe('read_comprehend');
    const e = buildExercise(task('v:shigoto', 'reading'), ctx({ readingRecalls: 6 }))!;
    expect(e.type).toBe('kanji_reading');
    expect(e.answers).toEqual(['しごと']);
    expect(e.grading).toBe('auto');
    const k = buildExercise(task('k:願', 'reading'), ctx())!;
    expect(k.type).toBe('kanji_reading');
    expect(k.answers).toEqual(['おねがいします']); // shortest word with 願
    const known = buildExercise(task('k:願', 'reading'), ctx({ knownVocabIds: ['v:okaikei-onegaishimasu'] }))!;
    expect(known.answers).toEqual(['おかいけいおねがいします']);
    expect(buildExercise(task('k:願', 'recall'), ctx())!).toMatchObject({ type: 'meaning_recall', answers: ['request', 'wish'] });
  });

  it('speak_response for spoken production', () => {
    const e = buildExercise(task('v:yoroshiku-onegaishimasu', 'spoken_production'), ctx())!;
    expect(e.type).toBe('speak_response');
    expect(e.answers.length).toBeGreaterThan(0);
  });

  it('kana recognition and listening', () => {
    expect(buildExercise(task('kana:シ', 'reading'), ctx())!).toMatchObject({ type: 'meaning_recall', answers: ['shi'] });
    expect(buildExercise(task('kana:シ', 'listening'), ctx())!).toMatchObject({ type: 'listen_comprehend', prompt: { audioText: 'シ' } });
  });

  it('applies the script stage to the target word', () => {
    const kana = buildExercise(task('v:shigoto', 'recall', 'new'), ctx({ readingRecalls: 0 }))!;
    expect(kana.scriptStage).toBe('kana');
    expect(kana.prompt.ja).toBe('しごと');
    const kanji = buildExercise(task('v:shigoto', 'recall', 'new'), ctx({ readingRecalls: 9 }))!;
    expect(kanji.scriptStage).toBe('kanji');
    expect(kanji.prompt.ja).toBe('仕事');
    const read = buildExercise(task('v:shigoto', 'reading'), ctx({ readingRecalls: 0 }))!;
    expect(read.prompt.ja).not.toContain('仕事');
  });

  it('honours preferType when valid, ignores it otherwise', () => {
    expect(buildExercise(task('v:koohii', 'written_production'), ctx({ preferType: 'translate_en_ja' }))!.type).toBe('translate_en_ja');
    expect(chooseExerciseType(task('v:koohii', 'written_production'), ctx({ preferType: 'kana_handwriting' }))).toBe('cloze_produce');
  });

  it('builds deterministic ids', () => {
    const a = buildExercise(task('v:koohii', 'written_production'), ctx())!;
    const b = buildExercise(task('v:koohii', 'written_production'), ctx())!;
    expect(a.id).toBe(b.id);
    expect(a.id).toBe(`cloze_produce:v:koohii:written_production:${a.sentence!.id}`);
  });

  it('returns null for unknown items and impossible combinations', () => {
    expect(buildExercise(task('v:nope', 'recall'), ctx())).toBeNull();
    expect(buildExercise(task('s:greet-001', 'recall'), ctx())).toBeNull();
    expect(buildExercise(task('g:wo-kudasai', 'handwriting'), ctx())).toBeNull();
  });
});

describe('context variety', () => {
  it('picks a different sentence than the recently used ones', () => {
    const first = buildExercise(task('v:sumimasen', 'listening'), ctx())!;
    const second = buildExercise(task('v:sumimasen', 'listening'), ctx({ recentSentenceIds: [first.sentence!.id] }))!;
    expect(second.sentence!.id).not.toBe(first.sentence!.id);
    const third = buildExercise(task('v:sumimasen', 'listening'), ctx({ recentSentenceIds: [second.sentence!.id, first.sentence!.id] }))!;
    expect([first.sentence!.id, second.sentence!.id]).not.toContain(third.sentence!.id);
  });

  it('cycles through many reviews without repeating until it must', () => {
    const recent: string[] = [];
    const seen = new Set<string>();
    const n = content.sentencesByItem.get('v:onegaishimasu')!.length;
    for (let i = 0; i < n; i++) {
      const e = buildExercise(task('v:onegaishimasu', 'reading'), ctx({ recentSentenceIds: recent }))!;
      expect(seen.has(e.sentence!.id)).toBe(false);
      seen.add(e.sentence!.id);
      recent.unshift(e.sentence!.id);
    }
    // All used: falls back to the least recently used one.
    const again = buildExercise(task('v:onegaishimasu', 'reading'), ctx({ recentSentenceIds: recent }))!;
    expect(again.sentence!.id).toBe(recent[recent.length - 1]);
  });

  it('prefers sentences whose other words the learner knows', () => {
    const all = content.sentencesByItem.get('v:kudasai')!;
    const target = all.find((s) => s.vocabIds.length >= 3)!;
    const others = target.vocabIds.filter((v) => v !== 'v:kudasai');
    const s = selectSentence('v:kudasai', ctx({ knownVocabIds: others }));
    const otherFamiliar = (id: string) => content.sentences.get(id)!.vocabIds.filter((v) => v !== 'v:kudasai').every((v) => others.includes(v));
    expect(otherFamiliar(s!.id)).toBe(true);
    expect(selectSentence('v:nothing', ctx())).toBeNull();
  });
});

describe('cloze and variants helpers', () => {
  it('never gaps a whole sentence', () => {
    const s = content.sentences.get('s:greet-001')!; // おはようございます。
    expect(makeCloze(s, 'v:ohayou-gozaimasu', content)).toBeNull();
    const e = buildExercise(task('v:ohayou-gozaimasu', 'grammar_application'), ctx())!;
    expect(e.prompt.ja ?? '').not.toBe(GAP + '。');
  });

  it('generates natural alternatives for requests', () => {
    const v = answerVariants(content.sentences.get('s:food-033')!, content); // ラーメンを一つください。
    expect(v[0]).toBe('ラーメンを一つください。');
    expect(v).toEqual(expect.arrayContaining(['ラーメン一つください', 'ラーメンを一つお願いします']));
    expect(v).not.toContain('ラーメンを一つをください');
    const t = answerVariants(content.sentences.get('s:food-047')!, content); // ホットでお願いします。
    expect(t).not.toContain('ホットでください');
    const w = answerVariants(content.sentences.get('s:intro-006')!, content); // 私はスミスです。
    expect(w).toContain('スミスです');
    const s = answerVariants(content.sentences.get('s:intro-037')!, content); // アニメが好きです。
    expect(s).toContain('アニメ好きです');
    const q = answerVariants(content.sentences.get('s:food-011')!, content); // 英語のメニューはありますか？
    expect(q).toContain('英語のメニューありますか');
  });
});

describe('kana first in reviews', () => {
  const KANJI = /[㐀-䶿一-鿿々]/;

  it('writes the whole sentence in kana for a learner who reads none of its words yet', () => {
    const fresh = ctx({ wordRecalls: new Map() });
    for (const id of ['v:shigoto', 'v:koohii', 'v:watashi']) {
      const reading = buildExercise(task(id, 'reading'), fresh)!;
      expect(reading.prompt.ja).toBeTruthy();
      expect(reading.prompt.ja).not.toMatch(KANJI);
      const gap = buildExercise(task(id, 'written_production'), fresh)!;
      if (gap.type === 'cloze_produce') expect(gap.prompt.ja).not.toMatch(KANJI);
    }
  });

  it('brings kanji back for words the learner reads well', () => {
    const e = buildExercise(task('v:shigoto', 'reading'), ctx({ wordRecalls: new Map() }))!;
    const s = e.sentence!;
    const all = new Map(s.tokens.filter((t) => t.vocabId).map((t) => [t.vocabId!, 99]));
    const later = buildExercise(task('v:shigoto', 'reading'), ctx({ wordRecalls: all, readingRecalls: 99, preferType: 'read_comprehend' }))!;
    expect(later.prompt.ja).toBe(later.sentence!.ja);
  });
});
