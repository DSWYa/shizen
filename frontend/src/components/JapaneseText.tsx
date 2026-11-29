import type { ScriptStage } from '@shizen/engine';
import { Fragment } from 'react';
import { cx } from './cx';

/** A piece of the written form with its own reading, for correct okurigana ruby ("食" + "た", "べる"). */
export interface RubyPart { text: string; reading?: string }

const HAS_KANJI = /[㐀-䶿一-鿿豈-﫿々〆ヵヶ]/;

export interface JapaneseTextProps {
  /** Written form as natives write it, e.g. "食べる". */
  text: string;
  /** Hiragana reading for the whole word, e.g. "たべる". */
  reading?: string;
  /** Optional per-segment readings; better ruby placement than a whole-word reading. */
  parts?: RubyPart[];
  /**
   * How the learner currently sees this item (engine ScriptStage):
   * - kana: reading only
   * - kana_kanji: reading, with the kanji form shown small above it
   * - furigana: kanji form with the reading above it
   * - kanji: kanji form only
   * Defaults to "kanji" (plain text).
   */
  stage?: ScriptStage;
  romaji?: string;
  showRomaji?: boolean;
  className?: string;
}

/** Renders Japanese with stage-appropriate ruby. Always sets lang="ja" so CJK glyphs are correct. */
export function JapaneseText({ text, reading, parts, stage = 'kanji', romaji, showRomaji = false, className }: JapaneseTextProps) {
  const needsRuby = HAS_KANJI.test(text) && Boolean(reading || parts?.some((p) => p.reading));
  let body: React.ReactNode = text;

  if (needsRuby && stage === 'kana') {
    body = reading ?? parts!.map((p) => p.reading ?? p.text).join('');
  } else if (needsRuby && stage === 'kana_kanji') {
    const kana = reading ?? parts!.map((p) => p.reading ?? p.text).join('');
    body = <ruby>{kana}<rp>(</rp><rt>{text}</rt><rp>)</rp></ruby>;
  } else if (needsRuby && stage === 'furigana') {
    body = parts?.length
      ? parts.map((p, i) => (p.reading && HAS_KANJI.test(p.text)
        ? <ruby key={i}>{p.text}<rp>(</rp><rt>{p.reading}</rt><rp>)</rp></ruby>
        : <Fragment key={i}>{p.text}</Fragment>))
      : <ruby>{text}<rp>(</rp><rt>{reading}</rt><rp>)</rp></ruby>;
  }

  return (
    <span className={cx('inline-flex flex-col', className)}>
      <span lang="ja" className="leading-[1.9]">{body}</span>
      {showRomaji && romaji && <span className="text-[0.7em] tracking-wide text-washi-400">{romaji}</span>}
    </span>
  );
}
