import { describe, expect, it } from 'vitest';
import { importBundleSegments, parseBundle } from './bundle';
import { LEXICON_FIXTURE } from './fixtures/subtitles';

const bundle = {
  kind: 'shizen-media-bundle',
  version: 1,
  generator: 'shizen-media 0.1.0',
  tokenizer: 'sudachipy/core/C',
  source: { file: 'C:\\media\\ep01.ja.srt', format: 'srt' },
  machine_transcript: false,
  segments: [
    {
      idx: 0, start_ms: 1000, end_ms: 3000, text: 'ラーメンを食べました', speaker: null,
      tokens: [
        { surface: 'ラーメン', reading: 'ラーメン', lemma: 'ラーメン', pos: '名詞' },
        { surface: 'を', reading: 'ヲ', lemma: 'を', pos: '助詞' },
        { surface: '食べ', reading: 'タベ', lemma: '食べる', lemma_reading: 'タベル', pos: '動詞' },
        { surface: 'まし', reading: 'マシ', lemma: 'ます', pos: '助動詞' },
        { surface: 'た', reading: 'タ', lemma: 'た', pos: '助動詞' },
      ],
    },
    { idx: 1, start_ms: 0, end_ms: 900, text: 'えきはどこ', speaker: '太郎', tokens: [{ surface: 'ずれ' }] },
  ],
};

describe('parseBundle', () => {
  it('accepts a valid bundle (object or JSON string) and keeps only the file name', () => {
    const r = parseBundle(JSON.stringify(bundle));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.bundle.source.file).toBe('ep01.ja.srt');
      expect(r.bundle.segments).toHaveLength(2);
    }
  });
  it('rejects wrong kinds, versions and malformed segments', () => {
    expect(parseBundle('{').ok).toBe(false);
    expect(parseBundle({ ...bundle, kind: 'x' }).ok).toBe(false);
    expect(parseBundle({ ...bundle, version: 2 }).ok).toBe(false);
    expect(parseBundle({ ...bundle, segments: [{ text: 1 }] }).ok).toBe(false);
  });
  it('marks whisper output as a machine transcript', () => {
    const r = parseBundle({ ...bundle, machine_transcript: undefined, source: { file: 'a.mp4', format: 'whisper' } });
    expect(r.ok && r.bundle.machine_transcript).toBe(true);
  });
});

describe('importBundleSegments', () => {
  it('links Sudachi tokens by lemma and re-links segments whose tokens do not match the text', () => {
    const r = parseBundle(bundle);
    if (!r.ok) throw new Error(r.error);
    const { segments, relinked } = importBundleSegments(r.bundle, LEXICON_FIXTURE);
    expect(relinked).toBe(1);
    expect(segments.map((s) => s.idx)).toEqual([0, 1]);
    expect(segments[0]!.text).toBe('えきはどこ'); // sorted by start time
    expect(segments[0]!.tokens.filter((t) => t.vocabId).map((t) => t.vocabId)).toEqual(['v:eki', 'v:doko']);
    const linked = segments[1]!.tokens;
    expect(linked.find((t) => t.vocabId === 'v:taberu')).toEqual({ surface: '食べました', reading: 'たべました', vocabId: 'v:taberu' });
    expect(linked.map((t) => t.surface)).toEqual(['ラーメン', 'を', '食べました']);
    expect(linked.find((t) => t.surface === 'ラーメン')!.vocabId).toBe('v:ramen');
  });
});

describe('fixed phrases split by Sudachi', () => {
  it('merges consecutive tokens into one linked phrase (longest match)', async () => {
    const { content } = await import('../content');
    const lexicon = [...content.vocab.values()];
    const tok = (surface: string, lemma: string, pos: string, reading = surface) => ({ surface, lemma, lemma_reading: reading, reading, pos });
    const bundle = parseBundle({
      kind: 'shizen-media-bundle', version: 1,
      source: { file: 'x.srt', format: 'srt' },
      segments: [
        { idx: 0, start_ms: 0, end_ms: 2000, text: 'はじめまして。', speaker: null,
          tokens: [tok('はじめ', 'はじめる', '動詞'), tok('まし', 'ます', '助動詞'), tok('て', 'て', '助詞'), tok('。', '。', '補助記号')] },
        { idx: 1, start_ms: 3000, end_ms: 5000, text: 'よろしくお願いします。', speaker: null,
          tokens: [tok('よろしく', 'よろしく', '副詞'), tok('お', 'お', '接頭辞'), tok('願い', '願う', '動詞', 'ねがい'), tok('し', 'する', '動詞'), tok('ます', 'ます', '助動詞'), tok('。', '。', '補助記号')] },
      ],
    });
    if ('error' in bundle) throw new Error(bundle.error);
    const { segments } = importBundleSegments(bundle.bundle, lexicon);
    expect(segments[0]!.tokens[0]).toMatchObject({ surface: 'はじめまして', vocabId: 'v:hajimemashite' });
    expect(segments[1]!.tokens[0]).toMatchObject({ surface: 'よろしくお願いします', vocabId: 'v:yoroshiku-onegaishimasu' });
  });
});

describe('reading fallback never turns particles into numbers', () => {
  it('links 二 and 三 written in kanji, but not the particle に or the suffix さん', async () => {
    const { content } = await import('../content');
    const lexicon = [...content.vocab.values()];
    const tok = (surface: string, lemma: string, pos: string, reading = surface) => ({ surface, lemma, lemma_reading: reading, reading, pos });
    const bundle = parseBundle({
      kind: 'shizen-media-bundle', version: 1,
      source: { file: 'x.srt', format: 'srt' },
      segments: [
        { idx: 0, start_ms: 0, end_ms: 2000, text: '駅に田中さん', speaker: null,
          tokens: [tok('駅', '駅', '名詞', 'えき'), tok('に', 'に', '助詞'), tok('田中', '田中', '名詞', 'たなか'), tok('さん', 'さん', '接尾辞')] },
        { idx: 1, start_ms: 3000, end_ms: 5000, text: '二つと三百円', speaker: null,
          tokens: [tok('二', '二', '名詞', 'に'), tok('つ', 'つ', '接尾辞'), tok('と', 'と', '助詞'), tok('三', '三', '名詞', 'さん'), tok('百', '百', '名詞', 'ひゃく'), tok('円', '円', '名詞', 'えん')] },
      ],
    });
    if ('error' in bundle) throw new Error(bundle.error);
    const { segments } = importBundleSegments(bundle.bundle, lexicon);
    const ids = (i: number) => segments[i]!.tokens.map((t) => t.vocabId ?? null);
    expect(ids(0)[1]).toBeNull(); // に is a particle
    expect(ids(0)).not.toContain('v:ni');
    expect(ids(1)[0]).toBe('v:futatsu'); // 二つ is a phrase in the lexicon
    expect(ids(1)).toContain('v:san-number');
  });
});

describe('same spelling, different word', () => {
  it('does not link 人 (ひと) to the counter 人 (にん), or フン to 分', async () => {
    const { content } = await import('../content');
    const lexicon = [...content.vocab.values()];
    const tok = (surface: string, lemma: string, pos: string, reading = surface) => ({ surface, lemma, lemma_reading: reading, reading, pos });
    const bundle = parseBundle({
      kind: 'shizen-media-bundle', version: 1,
      source: { file: 'x.srt', format: 'srt' },
      segments: [
        { idx: 0, start_ms: 0, end_ms: 2000, text: '人の道 フン', speaker: null,
          tokens: [{ surface: '人', reading: 'ひと', lemma: '人', pos: '名詞' }, tok('の', 'の', '助詞'), tok('道', '道', '名詞', 'みち'), tok(' ', ' ', '空白'), tok('フン', 'フン', '名詞', 'ふん')] },
      ],
    });
    if ('error' in bundle) throw new Error(bundle.error);
    const { segments } = importBundleSegments(bundle.bundle, lexicon);
    const ids = segments[0]!.tokens.map((t) => t.vocabId).filter(Boolean);
    expect(ids).not.toContain('v:nin');
    expect(ids).not.toContain('v:fun');
  });
});

describe('explanatory なんだ', () => {
  it('does not join な+ん in 好きなんだ into 何, but keeps それはなんだ', async () => {
    const { content } = await import('../content');
    const lexicon = [...content.vocab.values()];
    const tok = (surface: string, lemma: string, pos: string, reading = surface) => ({ surface, lemma, lemma_reading: reading, reading, pos });
    const bundle = parseBundle({
      kind: 'shizen-media-bundle', version: 1,
      source: { file: 'x.srt', format: 'srt' },
      segments: [
        { idx: 0, start_ms: 0, end_ms: 2000, text: '好きなんだ', speaker: null,
          tokens: [tok('好き', '好き', '形状詞', 'すき'), tok('な', 'だ', '助動詞'), tok('ん', 'ん', '助詞'), tok('だ', 'だ', '助動詞')] },
        { idx: 1, start_ms: 3000, end_ms: 5000, text: 'それはなんだ', speaker: null,
          tokens: [tok('それ', 'それ', '代名詞'), tok('は', 'は', '助詞'), tok('なん', '何', '代名詞', 'なに'), tok('だ', 'だ', '助動詞')] },
      ],
    });
    if ('error' in bundle) throw new Error(bundle.error);
    const { segments } = importBundleSegments(bundle.bundle, lexicon);
    expect(segments[0]!.tokens.map((t) => t.vocabId)).not.toContain('v:nani');
    expect(segments[1]!.tokens.map((t) => t.vocabId)).toContain('v:nani');
  });
});

describe('line translations', () => {
  it('reads per-line English and where it came from', () => {
    const b = parseBundle({
      kind: 'shizen-media-bundle', version: 1, source: { file: 'x.ass', format: 'ass' },
      translation: { language: 'en', source: 'embedded', label: 'Dialogue' },
      segments: [
        { idx: 0, start_ms: 0, end_ms: 1000, text: 'いらっしゃいませ', speaker: null, tokens: null, translation: ' Welcome! ' },
        { idx: 1, start_ms: 1000, end_ms: 2000, text: 'はい', speaker: null, tokens: null },
      ],
    });
    if (!b.ok) throw new Error(b.error);
    expect(b.bundle.translation).toEqual({ language: 'en', source: 'embedded', label: 'Dialogue' });
    const { segments } = importBundleSegments(b.bundle, []);
    expect(segments.map((s) => s.translation)).toEqual(['Welcome!', null]);
  });
});

describe('auxiliaries stay grammar', () => {
  it('folds the ない of 食べない into the verb instead of linking it to ない (not exist)', async () => {
    const { content } = await import('../content');
    const lexicon = [...content.vocab.values()];
    const tok = (surface: string, lemma: string, pos: string, reading = surface) => ({ surface, lemma, lemma_reading: reading, reading, pos });
    const bundle = parseBundle({
      kind: 'shizen-media-bundle', version: 1, source: { file: 'x.srt', format: 'srt' },
      segments: [
        { idx: 0, start_ms: 0, end_ms: 2000, text: '食べないわ', speaker: null,
          tokens: [{ surface: '食べ', reading: 'たべ', lemma: '食べる', lemma_reading: 'たべる', pos: '動詞' }, tok('ない', 'ない', '助動詞'), tok('わ', 'わ', '助詞')] },
      ],
    });
    if (!bundle.ok) throw new Error(bundle.error);
    const { segments } = importBundleSegments(bundle.bundle, lexicon);
    expect(segments[0]!.tokens[0]).toMatchObject({ surface: '食べない', vocabId: 'v:taberu' });
    expect(segments[0]!.tokens.map((t) => t.vocabId ?? null)).toEqual(['v:taberu', null]);
  });
});

describe('dictionary glosses', () => {
  it('carries a JMdict gloss from the bundle onto the linked token', () => {
    const b = parseBundle({
      kind: 'shizen-media-bundle', version: 1, source: { file: 'x.srt', format: 'srt' },
      segments: [{ idx: 0, start_ms: 0, end_ms: 1000, text: '鎮魂', speaker: null,
        tokens: [{ surface: '鎮魂', reading: 'ちんこん', lemma: '鎮魂', pos: '名詞', gloss: { id: '1432060', w: '鎮魂', r: 'ちんこん', m: ['repose of a soul'] } }] }],
    });
    if (!b.ok) throw new Error(b.error);
    const { segments } = importBundleSegments(b.bundle, []);
    expect(segments[0]!.tokens[0]).toEqual({ surface: '鎮魂', reading: 'ちんこん', gloss: { id: '1432060', w: '鎮魂', r: 'ちんこん', m: ['repose of a soul'] } });
    expect(segments[0]!.sourceTokens?.[0]?.gloss?.m).toEqual(['repose of a soul']);
  });
});
