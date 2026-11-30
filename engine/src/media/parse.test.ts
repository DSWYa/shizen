import { describe, expect, it } from 'vitest';
import { ASS_FIXTURE, SRT_FIXTURE, TEXT_FIXTURE, VTT_FIXTURE } from './fixtures/subtitles';
import { cleanCueText, dialogueText, stripRuby } from './normalize';
import { parseAss, stripAssText } from './parse-ass';
import { parseSrt } from './parse-srt';
import { parseText, splitSentences } from './parse-text';
import { parseVtt } from './parse-vtt';
import { detectFormat, parseSubtitles } from './parse';
import { formatTimestamp, parseTimestamp } from './time';

describe('parseTimestamp', () => {
  it('reads SRT, VTT and ASS forms', () => {
    expect(parseTimestamp('00:01:02,345')).toBe(62345);
    expect(parseTimestamp('01:02.345')).toBe(62345);
    expect(parseTimestamp('1:00:00.00')).toBe(3600000);
    expect(parseTimestamp('0:00:01.50')).toBe(1500); // ASS centiseconds
    expect(parseTimestamp('nope')).toBeNull();
    expect(parseTimestamp('00:75:00,000')).toBeNull();
  });
  it('formats for display', () => {
    expect(formatTimestamp(62345)).toBe('1:02');
    expect(formatTimestamp(3_723_000)).toBe('1:02:03');
  });
});

describe('normalisation', () => {
  it('extracts parenthesised and colon speaker labels', () => {
    expect(cleanCueText('（太郎）おはよう！')).toEqual({ text: 'おはよう！', speaker: '太郎', nonDialogue: false });
    expect(cleanCueText('花子：本当に？').speaker).toBe('花子');
    expect(cleanCueText('see http://example.com').speaker).toBeNull();
  });
  it('does not treat sound cues as speakers and flags non-dialogue', () => {
    expect(cleanCueText('（笑）そうだね')).toMatchObject({ speaker: null, text: '（笑）そうだね', nonDialogue: false });
    expect(cleanCueText('［拍手］')).toMatchObject({ text: '［拍手］', nonDialogue: true });
    expect(cleanCueText('（ドアが開く音）').nonDialogue).toBe(true);
    expect(cleanCueText('♪～ 夜空に ♪').nonDialogue).toBe(true);
    expect(dialogueText('［拍手］ありがとう（笑）')).toBe('ありがとう');
    expect(dialogueText('みんなのカフェ o(*≧▽≦)ツ')).toBe('みんなのカフェ');
    expect(dialogueText('（遮断機の警報音）')).toBe('');
    expect(dialogueText('寝かせて（ ^ω^）')).toBe('寝かせて');
  });
  it('strips dialogue dashes and ideographic spaces', () => {
    expect(cleanCueText('－行くよ\n－うん').text).toBe('行くよ\nうん');
    expect(cleanCueText('　はい　').text).toBe('はい');
  });
  it('strips ruby annotations', () => {
    expect(stripRuby('｜東京《とうきょう》へ')).toBe('東京へ');
    expect(stripRuby('漢字《かんじ》')).toBe('漢字');
    expect(stripRuby('食(た)べる')).toBe('食べる');
    expect(stripRuby('（笑）')).toBe('（笑）');
  });
});

describe('parseSrt', () => {
  const r = parseSrt(SRT_FIXTURE);
  it('handles BOM, CRLF, tags, multi-line and overlapping cues', () => {
    expect(r.format).toBe('srt');
    expect(r.segments.map((s) => s.text)).toEqual(['おはよう！', '今日はラーメンを\n食べました。', '本当に？', '［拍手］']);
    expect(r.segments.map((s) => s.idx)).toEqual([0, 1, 2, 3]);
    expect(r.segments[0]).toMatchObject({ start_ms: 1000, end_ms: 3500, speaker: '太郎' });
    expect(r.segments[2]).toMatchObject({ start_ms: 6800, speaker: '花子' }); // overlapping cue kept, sorted by start
    expect(r.segments[3]!.nonDialogue).toBe(true);
  });
  it('tolerates missing index lines and missing blank separators', () => {
    const s = parseSrt('00:00:01.000 --> 00:00:02.000\nはい\n2\n00:00:03,000 --> 00:00:04,000\nいいえ');
    expect(s.segments.map((x) => x.text)).toEqual(['はい', 'いいえ']);
  });
  it('warns about broken timings instead of throwing', () => {
    const s = parseSrt('1\n00:00:xx --> 00:00:02,000\nはい\n');
    expect(s.segments).toHaveLength(0);
    expect(s.warnings).toHaveLength(1);
  });
});

describe('parseVtt', () => {
  const r = parseVtt(VTT_FIXTURE);
  it('skips header/NOTE/STYLE, ignores cue settings and reads voice tags', () => {
    expect(r.segments).toHaveLength(2);
    expect(r.segments[0]).toMatchObject({ start_ms: 1000, end_ms: 3000, text: 'じゃあ、始めよう。', speaker: '先生' });
  });
  it('drops <rt> readings, decodes entities and keeps line breaks', () => {
    expect(r.segments[1]!.text).toBe('漢字を読む\nのは難しい & 楽しい');
  });
  it('handles CRLF and BOM', () => {
    const s = parseVtt('﻿WEBVTT\r\n\r\n00:01.000 --> 00:02.000\r\nはい\r\n');
    expect(s.segments[0]!.text).toBe('はい');
  });
});

describe('parseAss', () => {
  const r = parseAss(ASS_FIXTURE);
  it('reads Dialogue lines only, strips overrides and converts \\N', () => {
    expect(r.segments.map((s) => s.text)).toEqual(['行こう、\n早く！', '駅はどこ、ですか', '♪～']);
    expect(r.segments[0]).toMatchObject({ start_ms: 1000, end_ms: 3500, speaker: '太郎' });
  });
  it('keeps commas inside the text field and drops vector drawings', () => {
    expect(r.segments[1]!.text).toBe('駅はどこ、ですか');
    expect(stripAssText('{\\p1}m 0 0 l 1 1{\\p0}はい\\hです')).toBe('はい です');
  });
  it('flags music-only lines as non-dialogue', () => expect(r.segments[2]!.nonDialogue).toBe(true));
});

describe('parseText', () => {
  it('splits by 。！？ and line breaks', () => {
    const r = parseText(TEXT_FIXTURE);
    expect(r.segments.map((s) => s.text)).toEqual(['おはようございます。', '今日は暑いですね！', 'そうですか？', 'はい']);
    expect(r.segments.every((s) => s.start_ms === null)).toBe(true);
  });
  it('keeps closing quotes with their sentence', () => {
    expect(splitSentences('「行こう！」と言った。じゃあね')).toEqual(['「行こう！」', 'と言った。', 'じゃあね']);
  });
});

describe('parseSubtitles', () => {
  it('detects format by extension, then by content', () => {
    expect(detectFormat('', 'ep1.ja.SRT')).toBe('srt');
    expect(detectFormat('', 'a.ssa')).toBe('ass');
    expect(detectFormat(VTT_FIXTURE)).toBe('vtt');
    expect(detectFormat(ASS_FIXTURE)).toBe('ass');
    expect(detectFormat(SRT_FIXTURE)).toBe('srt');
    expect(detectFormat(TEXT_FIXTURE, 'notes.txt')).toBe('txt');
    expect(detectFormat('ただのテキスト')).toBe('txt');
  });
  it('dispatches to the right parser', () => {
    expect(parseSubtitles(ASS_FIXTURE, 'x.ass').segments).toHaveLength(3);
    expect(parseSubtitles(SRT_FIXTURE).format).toBe('srt');
  });
});
