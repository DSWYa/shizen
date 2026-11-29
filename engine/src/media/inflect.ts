/**
 * Approximate conjugation tables used by the lexicon linker.
 *
 * This is NOT a morphological analyser. It generates a finite list of common
 * surface forms (polite, past, te, negative, volitional, potential/passive,
 * conditional, a few contractions) for ichidan / godan / suru / kuru verbs and
 * i-adjectives, so that 食べました or 読んでる still link to 食べる / 読む.
 * Misses (rare forms, compound auxiliaries) fall back to the unlinked path.
 * SudachiPy bundles (scripts/media) give real lemmas when accuracy matters.
 */

export type InflectionClass = 'ichidan' | 'godan' | 'suru' | 'kuru' | 'adj-i' | 'none';

export interface InflectedForm {
  surface: string;
  reading: string;
  /** true for the dictionary form itself */
  base: boolean;
}

const HAS_KANJI = /[㐀-鿿々]/;

export function inflectionClass(written: string, pos: string | undefined): InflectionClass {
  const p = (pos ?? '').toLowerCase();
  if (/kuru|カ変/.test(p) || (/irregular/.test(p) && /(来る|くる)$/.test(written))) return 'kuru';
  if (/suru|サ変/.test(p) || (/irregular/.test(p) && /する$/.test(written))) return /する$/.test(written) ? 'suru' : 'none';
  if (/ichidan|\bv1\b|ru-verb|一段/.test(p)) return /る$/.test(written) ? 'ichidan' : 'none';
  if (/godan|\bv5|u-verb|五段/.test(p)) return /[うくぐすつぬぶむる]$/.test(written) ? 'godan' : 'none';
  if (/adj-i|i-adj|adjective-i|形容詞/.test(p) && !/na/.test(p)) return /い$/.test(written) ? 'adj-i' : 'none';
  if (!p && /する$/.test(written) && written.length > 2) return 'suru';
  return 'none';
}

const ICHIDAN_SUFFIXES = [
  'ます', 'ました', 'ません', 'ませんでした', 'ましょう', 'た', 'たら', 'たり', 'て', 'てる', 'ていた', 'てた',
  'ない', 'なかった', 'なくて', 'ないで', 'なきゃ', 'たい', 'たかった', 'たくない', 'られる', 'られない', 'られた',
  'させる', 'させた', 'よう', 'れば', 'ろ', 'ず', 'ちゃう', 'ちゃった', 'ながら',
];

const GODAN_ROWS: Record<string, { a: string; i: string; e: string; o: string; te: string; ta: string }> = {
  う: { a: 'わ', i: 'い', e: 'え', o: 'お', te: 'って', ta: 'った' },
  く: { a: 'か', i: 'き', e: 'け', o: 'こ', te: 'いて', ta: 'いた' },
  ぐ: { a: 'が', i: 'ぎ', e: 'げ', o: 'ご', te: 'いで', ta: 'いだ' },
  す: { a: 'さ', i: 'し', e: 'せ', o: 'そ', te: 'して', ta: 'した' },
  つ: { a: 'た', i: 'ち', e: 'て', o: 'と', te: 'って', ta: 'った' },
  ぬ: { a: 'な', i: 'に', e: 'ね', o: 'の', te: 'んで', ta: 'んだ' },
  ぶ: { a: 'ば', i: 'び', e: 'べ', o: 'ぼ', te: 'んで', ta: 'んだ' },
  む: { a: 'ま', i: 'み', e: 'め', o: 'も', te: 'んで', ta: 'んだ' },
  る: { a: 'ら', i: 'り', e: 'れ', o: 'ろ', te: 'って', ta: 'った' },
};

/** Suffix list (applied to a stem) for one word, independent of written vs reading. */
function suffixTable(cls: InflectionClass, last: string, isIku: boolean): { strip: number; endings: string[] } {
  switch (cls) {
    case 'ichidan':
      return { strip: 1, endings: ['る', ...ICHIDAN_SUFFIXES, ''] };
    case 'godan': {
      const r = GODAN_ROWS[last]!;
      const te = isIku ? 'って' : r.te;
      const ta = isIku ? 'った' : r.ta;
      const chau = te.endsWith('で') ? te.slice(0, -1) + 'じゃ' : te.slice(0, -1) + 'ちゃ';
      return {
        strip: 1,
        endings: [
          last,
          ...['ます', 'ました', 'ません', 'ませんでした', 'ましょう', 'たい', 'たかった', 'たくない', 'ながら', ''].map((s) => r.i + s),
          ...['ない', 'なかった', 'なくて', 'ないで', 'なきゃ', 'れる', 'れた', 'れない', 'せる', 'せた'].map((s) => r.a + s),
          te, ta, te + 'る', te.slice(0, -1) + (te.endsWith('で') ? 'でた' : 'てた'), ta + 'ら', ta + 'り',
          chau + 'う', chau + 'った',
          ...['ば', 'る', 'ます', 'ない', 'た'].map((s) => r.e + s),
          r.o + 'う',
        ],
      };
    }
    case 'suru':
      return {
        strip: 2,
        endings: ['する', 'します', 'しました', 'しません', 'しませんでした', 'しましょう', 'した', 'したら', 'して',
          'してる', 'してた', 'しない', 'しなかった', 'しなくて', 'しよう', 'すれば', 'しろ', 'したい', 'される',
          'させる', 'しちゃう', 'しちゃった', 'しながら', ''],
      };
    case 'adj-i':
      return {
        strip: 1,
        endings: ['い', 'かった', 'くない', 'くなかった', 'くて', 'く', 'ければ', 'かったら', 'さ', 'そう', 'すぎ', 'すぎる', 'くなる', 'くなった'],
      };
    default:
      return { strip: 0, endings: [''] };
  }
}

const KURU_READINGS = ['くる', 'きます', 'きました', 'きません', 'きた', 'きたら', 'きて', 'きてる', 'こない', 'こなかった', 'こよう', 'くれば', 'こい', 'こられる', 'きたい'];

/**
 * All surface/reading pairs for a lexicon word. The dictionary form comes first.
 * Bare stems (食べ, 読み, 勉強) are only emitted when they contain kanji, to
 * avoid one-kana stems matching everywhere.
 */
export function inflect(written: string, reading: string, pos: string | undefined): InflectedForm[] {
  const cls = inflectionClass(written, pos);
  const base: InflectedForm = { surface: written, reading, base: true };
  if (cls === 'none') {
    // Noun entries tagged as suru-verbs (勉強, pos "noun-suru") also link 勉強します etc.
    if (/suru|サ変/i.test(pos ?? '') && !written.endsWith('する')) {
      return [base, ...inflect(written + 'する', reading + 'する', 'verb-suru').map((f) => ({ ...f, base: false }))];
    }
    return [base];
  }

  if (cls === 'kuru') {
    const wPrefix = written.replace(/(来る|くる)$/, '');
    const rPrefix = reading.replace(/くる$/, '');
    const kanji = written.endsWith('来る');
    return KURU_READINGS.map((r, i) => ({
      surface: wPrefix + (kanji ? '来' + r.slice(1) : r),
      reading: rPrefix + r,
      base: i === 0,
    }));
  }

  const last = written.slice(-1);
  const isIku = cls === 'godan' && /(行く|いく)$/.test(written);
  let { strip, endings } = suffixTable(cls, last, isIku);
  let wStem = written.slice(0, written.length - strip);
  let rStem = reading.slice(0, reading.length - strip);
  // いい / 良い conjugate on よ-.
  if (cls === 'adj-i' && reading === 'いい') {
    rStem = 'よ';
    if (written === 'いい') wStem = 'よ';
    endings = endings.filter((e) => e !== 'い');
  }
  const out: InflectedForm[] = [base];
  const seen = new Set([written]);
  for (const e of endings) {
    const surface = wStem + e;
    if (seen.has(surface)) continue;
    if (e === '' && !HAS_KANJI.test(surface)) continue;
    if (surface.length === 0) continue;
    seen.add(surface);
    out.push({ surface, reading: rStem + e, base: false });
  }
  return out;
}
