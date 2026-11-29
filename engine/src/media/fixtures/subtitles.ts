/**
 * Test fixtures. These lines were written for the tests; they are not taken
 * from, or attributed to, any real show.
 */
import type { LexiconEntry } from '../types';

export const SRT_FIXTURE =
  '﻿1\r\n' +
  '00:00:01,000 --> 00:00:03,500\r\n' +
  '（太郎）おはよう！\r\n' +
  '\r\n' +
  '2\r\n' +
  '00:00:04,000 --> 00:00:07,200\r\n' +
  '{\\an8}<i>今日は</i>ラーメンを\r\n' +
  '食べました。\r\n' +
  '\r\n' +
  '3\r\n' +
  '00:00:07,500 --> 00:00:09,000\r\n' +
  '［拍手］\r\n' +
  '\r\n' +
  '4\r\n' +
  '00:00:06,800 --> 00:00:08,000\r\n' +
  '花子：本当に？\r\n';

export const VTT_FIXTURE = [
  'WEBVTT - test',
  '',
  'NOTE written for tests',
  '',
  'STYLE',
  '::cue { color: white }',
  '',
  'intro',
  '00:01.000 --> 00:03.000 line:0 position:50% align:center',
  '<v 先生>じゃあ、<c.yellow>始めよう</c>。',
  '',
  '00:00:03.500 --> 00:00:06.000',
  '<ruby>漢字<rt>かんじ</rt></ruby>を読む',
  'のは難しい &amp; 楽しい',
  '',
].join('\n');

export const ASS_FIXTURE = [
  '[Script Info]',
  'Title: test',
  'ScriptType: v4.00+',
  '',
  '[V4+ Styles]',
  'Format: Name, Fontname, Fontsize, PrimaryColour',
  'Style: Default,Arial,20,&H00FFFFFF',
  '',
  '[Events]',
  'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  'Dialogue: 0,0:00:01.00,0:00:03.50,Default,太郎,0,0,0,,{\\an8}{\\i1}行こう{\\i0}、\\N早く！',
  'Comment: 0,0:00:02.00,0:00:03.00,Default,,0,0,0,,これはコメント',
  'Dialogue: 0,0:00:04.00,0:00:06.00,Default,,0,0,0,,{\\p1}m 0 0 l 100 0 100 100{\\p0}駅はどこ、ですか',
  'Dialogue: 0,0:00:06.50,0:00:08.00,Sign,,0,0,0,,{\\pos(10,10)}♪～',
].join('\r\n');

export const TEXT_FIXTURE = '﻿おはようございます。今日は暑いですね！\r\nそうですか？\r\n\r\nはい';

export const LEXICON_FIXTURE: LexiconEntry[] = [
  { id: 'v:ohayou', written: 'おはよう', reading: 'おはよう', pos: 'expression', meanings: ['good morning (casual)'] },
  { id: 'v:kyou', written: '今日', reading: 'きょう', pos: 'noun', meanings: ['today'] },
  { id: 'v:ramen', written: 'ラーメン', reading: 'らーめん', pos: 'noun', meanings: ['ramen'] },
  { id: 'v:taberu', written: '食べる', reading: 'たべる', pos: 'verb-ichidan', meanings: ['to eat'] },
  { id: 'v:yomu', written: '読む', reading: 'よむ', pos: 'verb-godan', meanings: ['to read'] },
  { id: 'v:iku', written: '行く', reading: 'いく', pos: 'verb-godan', meanings: ['to go'] },
  { id: 'v:hontou', written: '本当', reading: 'ほんとう', alternates: ['ほんと'], pos: 'noun', meanings: ['truth; really'] },
  { id: 'v:atsui', written: '暑い', reading: 'あつい', pos: 'adj-i', meanings: ['hot (weather)'] },
  { id: 'v:benkyou', written: '勉強', reading: 'べんきょう', pos: 'noun-suru', meanings: ['study'] },
  { id: 'v:eki', written: '駅', reading: 'えき', pos: 'noun', meanings: ['station'] },
  { id: 'v:doko', written: 'どこ', reading: 'どこ', pos: 'pronoun', meanings: ['where'] },
  { id: 'v:kami-paper', written: '紙', reading: 'かみ', pos: 'noun', meanings: ['paper'] },
  { id: 'v:kami-hair', written: '髪', reading: 'かみ', pos: 'noun', meanings: ['hair'] },
  { id: 'v:kuru', written: '来る', reading: 'くる', pos: 'verb-kuru', meanings: ['to come'] },
];
