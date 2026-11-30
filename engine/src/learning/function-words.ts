/**
 * Short explanations of particles, endings and other small function words, so
 * a scene breakdown can say something about every word in a line, not only the
 * ones in the vocabulary list.
 *
 * Written for SHIZEN (not quotes). Each entry lists its usual uses; in a given
 * line only one applies, so the breakdown presents them as "usually", never as
 * an analysis of that exact line. Register is marked on every entry.
 */
import type { Register } from '../types';

export interface FunctionWord {
  /** What it does, in a few words per use. */
  uses: string[];
  registers: Register[];
  /**
   * A curriculum grammar point it signals on its own (sentence endings like よ,
   * って, けど). Particles like は or に take part in many patterns, so they
   * have none: a line with は is not necessarily "N1 は N2 です".
   */
  grammarId?: string;
}

const FW: Record<string, FunctionWord> = {
  は: { uses: ['marks the topic: "as for …"'], registers: ['neutral'] },
  が: { uses: ['marks the subject (often new or emphasised information)', 'at the end of a clause: "but …"'], registers: ['neutral'] },
  を: { uses: ['marks the object of the verb'], registers: ['neutral'] },
  に: { uses: ['to / into (a destination)', 'at (a time)', 'for, toward (a person: gives to, says to)'], registers: ['neutral'] },
  で: { uses: ['at / in (where something happens)', 'by, with (a means)', 'te-form of だ: "is …, and"'], registers: ['neutral'] },
  へ: { uses: ['toward (a direction)'], registers: ['neutral'] },
  と: { uses: ['and (between nouns)', 'with (someone)', 'quotes: "… (he) said"', 'when / if'], registers: ['neutral'] },
  も: { uses: ['also, too', 'even'], registers: ['neutral'] },
  の: { uses: ["'s, of (connects nouns)", 'the one (stands for a noun)', 'at the end: a casual question or explanation'], registers: ['neutral'] },
  か: { uses: ['turns a sentence into a question', 'or (between options)'], registers: ['neutral'] },
  ね: { uses: ['seeks agreement: "…, right?" / "isn\'t it"'], registers: ['neutral'], grammarId: 'g:yo-ne' },
  よ: { uses: ['tells the listener something new: "you know", "I tell you"'], registers: ['neutral'], grammarId: 'g:yo-ne' },
  よね: { uses: ['"…, right?" when you\'re fairly sure'], registers: ['casual'], grammarId: 'g:yo-ne' },
  な: { uses: ['at the end: "don\'t …!" after a dictionary-form verb', 'at the end: musing, "huh" (to oneself)', 'links a な-adjective to a noun'], registers: ['casual', 'rough'] },
  なあ: { uses: ['drawn-out musing: "man, …", "I wish …"'], registers: ['casual'] },
  ぞ: { uses: ['forceful emphasis at the end'], registers: ['rough', 'anime'] },
  ぜ: { uses: ['friendly, cocky emphasis at the end: "let\'s …!"'], registers: ['rough', 'anime'] },
  わ: { uses: ['soft emphasis at the end (often feminine in fiction; in Kansai, neutral)'], registers: ['casual', 'anime'] },
  さ: { uses: ['filler or light emphasis: "like, …", "y\'know"'], registers: ['casual'] },
  って: { uses: ['quotes: "(someone) said …"', 'topic, like は: "this … thing"'], registers: ['casual'], grammarId: 'g:tte-quote' },
  から: { uses: ['from (a place or time)', 'because (after a reason)'], registers: ['neutral'] },
  まで: { uses: ['until, as far as'], registers: ['neutral'] },
  けど: { uses: ['but, although', 'softens a statement or request at the end'], registers: ['casual'], grammarId: 'g:kedo' },
  けれど: { uses: ['but, although'], registers: ['neutral'], grammarId: 'g:kedo' },
  だけど: { uses: ['"but" at the start of a sentence'], registers: ['casual'], grammarId: 'g:kedo' },
  でも: { uses: ['but (at the start)', 'even, or something'], registers: ['neutral'] },
  し: { uses: ['and also (listing reasons)'], registers: ['casual'] },
  より: { uses: ['than (comparison)'], registers: ['neutral'] },
  や: { uses: ['and so on (a sample list)'], registers: ['neutral'] },
  ば: { uses: ['if (conditional ending)'], registers: ['neutral'] },
  たら: { uses: ['if / when (after something happens)'], registers: ['neutral'] },
  だけ: { uses: ['only, just'], registers: ['neutral'] },
  しか: { uses: ['nothing but (with a negative verb)'], registers: ['neutral'] },
  ながら: { uses: ['while doing'], registers: ['neutral'] },
  て: { uses: ['connects actions: "…, and then"', 'with いる (てる): ongoing action or state', 'alone at the end: a casual request'], registers: ['neutral'] },
  た: { uses: ['past tense (plain)'], registers: ['casual'], grammarId: 'g:plain-past' },
  だ: { uses: ['"is" (plain form of です)'], registers: ['casual'], grammarId: 'g:plain-nonpast' },
  だった: { uses: ['"was" (plain past of だ)'], registers: ['casual'], grammarId: 'g:adj-past' },
  です: { uses: ['"is" (polite)'], registers: ['polite'] },
  でした: { uses: ['"was" (polite past)'], registers: ['polite'] },
  ます: { uses: ['polite verb ending'], registers: ['polite'] },
  ました: { uses: ['polite past verb ending'], registers: ['polite'] },
  ません: { uses: ['polite negative verb ending'], registers: ['polite'] },
  ましょう: { uses: ['"let\'s …" (polite)'], registers: ['polite'], grammarId: 'g:masen-ka' },
  ない: { uses: ['negative: "not …" (plain)'], registers: ['casual'], grammarId: 'g:plain-negative' },
  ねえ: { uses: ['"isn\'t it", or "hey!" to get attention', 'rough form of ない: "not"'], registers: ['casual', 'rough'] },
  ん: { uses: ['short for の: explains or asks for an explanation (〜んだ, 〜んです)', 'short for ない in rough or old-fashioned speech'], registers: ['casual'] },
  じゃ: { uses: ['short for では: "well then"', 'in じゃない: "is not"'], registers: ['casual'] },
  じゃん: { uses: ['"…, isn\'t it!" / "see?" (short for じゃない)'], registers: ['casual'] },
  たい: { uses: ['"want to …" after a verb stem'], registers: ['neutral'], grammarId: 'g:tai-desu' },
  う: { uses: ['volitional: "let\'s …" / "I\'ll …"'], registers: ['casual'] },
  よう: { uses: ['volitional: "let\'s …" / "I\'ll …"', 'like, as if'], registers: ['casual'] },
  れる: { uses: ['can (potential)', 'passive: "gets …ed"', 'respectful'], registers: ['neutral'] },
  られる: { uses: ['can (potential)', 'passive: "gets …ed"', 'respectful'], registers: ['neutral'] },
  せる: { uses: ['make / let someone do'], registers: ['neutral'] },
  させる: { uses: ['make / let someone do'], registers: ['neutral'] },
  ちゃう: { uses: ['"end up …" or "go ahead and …" (casual てしまう)'], registers: ['casual'] },
  じゃう: { uses: ['"end up …" (casual でしまう)'], registers: ['casual'] },
  っす: { uses: ['rough-polite です, used by juniors and athletes'], registers: ['casual', 'anime'] },
  かな: { uses: ['"I wonder …"'], registers: ['casual'] },
  っけ: { uses: ['"what was it again?" (checking a memory)'], registers: ['casual'] },
  ください: { uses: ['"please …" (polite request)'], registers: ['polite'] },
};

/** Explanations for a word's surface, or null for anything that isn't a function word we know. */
export function functionWord(surface: string): FunctionWord | null {
  const s = surface.trim().replace(/[ー〜～]+$/u, '');
  return FW[s] ?? null;
}

export function functionWordCount(): number {
  return Object.keys(FW).length;
}
