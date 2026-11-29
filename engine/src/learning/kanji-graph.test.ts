import { describe, expect, it } from 'vitest';
import { content, contentBundle } from '../content';
import type { KanjiInfo, VocabularyItem } from '../types';
import {
  alignReading,
  buildKanjiGraph,
  isWordReadingKnown,
  kanjiReadingsAcrossWords,
  kanjiRecognition,
  readingCandidates,
  relatedVocab,
} from './kanji-graph';
import { row } from './test-helpers';

const graph = buildKanjiGraph(contentBundle.vocabulary, contentBundle.kanji);

describe('kanji graph', () => {
  it('links every kanji to the vocabulary that uses it', () => {
    expect(graph.kanjiToVocab.get('k:願')).toEqual(
      expect.arrayContaining(['v:yoroshiku-onegaishimasu', 'v:onegaishimasu', 'v:okaikei-onegaishimasu', 'v:mou-ichido-onegaishimasu']),
    );
    expect(graph.vocabToKanji.get('v:nihongo')).toEqual(['k:日', 'k:本', 'k:語']);
    for (const k of contentBundle.kanji) expect(graph.kanjiToVocab.get(k.id)?.length, k.id).toBeGreaterThan(0);
  });

  it('finds related words through shared kanji', () => {
    const rel = relatedVocab(graph, 'v:nihongo');
    expect(rel[0]).toEqual({ vocabId: 'v:nihon', sharedKanji: ['k:日', 'k:本'] });
    expect(rel.map((r) => r.vocabId)).toContain('v:eigo');
    expect(relatedVocab(graph, 'v:geemu')).toEqual([]);
  });

  it('aligns per-word readings, including rendaku, gemination and 々', () => {
    const kb = content.kanjiByChar;
    expect(alignReading('学生', 'がくせい', kb)?.map((s) => s.reading)).toEqual(['がく', 'せい']);
    expect(alignReading('大丈夫', 'だいじょうぶ', kb)?.map((s) => s.reading)).toEqual(['だい', 'じょう', 'ぶ']);
    expect(alignReading('出身', 'しゅっしん', kb)?.map((s) => s.reading)).toEqual(['しゅっ', 'しん']);
    expect(alignReading('別々', 'べつべつ', kb)?.map((s) => s.reading)).toEqual(['べつ', 'べつ']);
    expect(alignReading('持ち帰り', 'もちかえり', kb)?.map((s) => s.reading)).toEqual(['も', 'ち', 'かえ', 'り']);
    expect(alignReading('一人', 'ひとり', kb)).toBeNull(); // jukujikun: cannot be split
  });

  it('keeps readings independent per word: one kanji, different readings', () => {
    const one = kanjiReadingsAcrossWords(graph, 'k:一');
    const readings = new Map(one.map((r) => [r.reading, r.vocabIds]));
    expect(readings.get('いち')).toContain('v:ichiban');
    expect(readings.get('ひと')).toContain('v:hitotsu');
    expect(readings.get(null)).toContain('v:hitori');
    const nin = kanjiReadingsAcrossWords(graph, 'k:人');
    expect(nin.map((r) => r.reading)).toEqual(expect.arrayContaining(['にん', null]));
  });

  it('never infers a word reading from another word with the same kanji', () => {
    const schedule = [row('v:ichiban', 'reading', {}, { successful_recalls: 5 })];
    expect(isWordReadingKnown('v:ichiban', schedule)).toBe(true);
    expect(isWordReadingKnown('v:hitotsu', schedule)).toBe(false);
    expect(isWordReadingKnown('v:ichiban', [row('v:ichiban', 'recall', {}, { successful_recalls: 5 })])).toBe(false);
    expect(kanjiRecognition(graph, 'k:一', schedule)).toEqual({ known: ['v:ichiban'], total: graph.kanjiToVocab.get('k:一')!.length });
  });

  it('builds readings candidates from kanji data', () => {
    const k: KanjiInfo = { id: 'k:茶', char: '茶', meanings: ['tea'], onyomi: ['チャ', 'サ'], kunyomi: [] };
    expect(readingCandidates(k)).toEqual(expect.arrayContaining(['ちゃ', 'さ', 'ざ']));
    expect(readingCandidates(undefined)).toEqual([]);
  });

  it('handles words without kanji data', () => {
    const v: VocabularyItem = {
      id: 'v:x', written: '猫', reading: 'ねこ', meanings: ['cat'], pos: 'noun', milestones: [], topics: [], intent: 'active',
      registers: ['neutral'], priority: { spokenFrequency: 0, usefulness: 0, personalInterest: 0 }, kanji: ['k:猫'],
    };
    const g = buildKanjiGraph([v]);
    expect(g.edges).toEqual([{ kanjiId: 'k:猫', vocabId: 'v:x', reading: null }]);
  });
});
