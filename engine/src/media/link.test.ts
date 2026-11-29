import { describe, expect, it } from 'vitest';
import { LEXICON_FIXTURE } from './fixtures/subtitles';
import { inflect, inflectionClass } from './inflect';
import { buildLinker, isWordToken, kataToHira } from './link';

const linker = buildLinker(LEXICON_FIXTURE);
const ids = (text: string) => linker.link(text).filter((t) => t.vocabId).map((t) => `${t.surface}=${t.vocabId}`);

describe('inflect', () => {
  it('classifies by pos', () => {
    expect(inflectionClass('食べる', 'verb-ichidan')).toBe('ichidan');
    expect(inflectionClass('読む', 'verb-godan')).toBe('godan');
    expect(inflectionClass('暑い', 'adj-i')).toBe('adj-i');
    expect(inflectionClass('勉強する', undefined)).toBe('suru');
    expect(inflectionClass('本', 'noun')).toBe('none');
  });
  it('pairs written and reading forms', () => {
    const f = inflect('食べる', 'たべる', 'verb-ichidan');
    expect(f[0]).toEqual({ surface: '食べる', reading: 'たべる', base: true });
    expect(f).toContainEqual({ surface: '食べました', reading: 'たべました', base: false });
    expect(f).toContainEqual({ surface: '食べ', reading: 'たべ', base: false });
  });
  it('builds godan te/ta forms, including 行く', () => {
    const yomu = inflect('読む', 'よむ', 'verb-godan').map((f) => f.surface);
    expect(yomu).toEqual(expect.arrayContaining(['読んで', '読んだ', '読みます', '読まない', '読める', '読もう', '読んでる']));
    const iku = inflect('行く', 'いく', 'verb-godan').map((f) => f.surface);
    expect(iku).toEqual(expect.arrayContaining(['行って', '行った', '行きます']));
    expect(iku).not.toContain('行いて');
  });
  it('handles いい and 来る', () => {
    expect(inflect('いい', 'いい', 'adj-i').map((f) => f.surface)).toEqual(expect.arrayContaining(['いい', 'よかった', 'よくない']));
    const kuru = inflect('来る', 'くる', 'verb-kuru');
    expect(kuru).toContainEqual({ surface: '来ない', reading: 'こない', base: false });
    expect(kuru).toContainEqual({ surface: '来ます', reading: 'きます', base: false });
  });
  it('does not emit bare kana stems', () => {
    expect(inflect('いる', 'いる', 'verb-ichidan').map((f) => f.surface)).not.toContain('い');
  });
});

describe('buildLinker', () => {
  it('round-trips the input text exactly', () => {
    for (const text of ['今日はラーメンを\n食べました。', '［拍手］ありがとう', '𠮷野家に行った！ OK?', '']) {
      expect(linker.link(text).map((t) => t.surface).join('')).toBe(text);
    }
  });
  it('links written forms, inflections and readings', () => {
    expect(ids('今日はラーメンを食べました。')).toEqual(['今日=v:kyou', 'ラーメン=v:ramen', '食べました=v:taberu']);
    expect(ids('きょうもよんでる')).toEqual(['きょう=v:kyou', 'よんでる=v:yomu']);
    expect(ids('暑かったね')).toEqual(['暑かった=v:atsui']);
    expect(ids('勉強しました')).toEqual(['勉強しました=v:benkyou']);
    expect(ids('ほんとに')).toEqual(['ほんと=v:hontou']);
    expect(ids('来なかった')).toEqual(['来なかった=v:kuru']);
  });
  it('matches katakana text against hiragana readings and vice versa', () => {
    expect(ids('らーめん')).toEqual(['らーめん=v:ramen']);
    expect(ids('キョウ')).toEqual(['キョウ=v:kyou']);
    expect(kataToHira('ラーメン')).toBe('らーめん');
  });
  it('prefers the longest match', () => {
    const l = buildLinker([...LEXICON_FIXTURE, { id: 'v:kyouha', written: '今日は', reading: 'こんにちは', pos: 'expression' }]);
    expect(l.link('今日は').map((t) => t.vocabId)).toEqual(['v:kyouha']);
  });
  it('leaves ambiguous kana homophones unlinked but segmented', () => {
    const toks = linker.link('かみ');
    expect(toks).toEqual([{ surface: 'かみ', reading: 'かみ' }]);
    expect(ids('紙と髪')).toEqual(['紙=v:kami-paper', '髪=v:kami-hair']);
  });
  it('groups unmatched text by script and isolates punctuation and SFX', () => {
    const toks = linker.link('［拍手］すごいカメラ！');
    expect(toks.map((t) => t.surface)).toEqual(['［拍手］', 'すごい', 'カメラ', '！']);
    expect(toks.map(isWordToken)).toEqual([false, true, true, false]);
  });
  it('works with an empty lexicon', () => {
    expect(buildLinker([]).link('今日は').map((t) => t.surface)).toEqual(['今日', 'は']);
  });
});
