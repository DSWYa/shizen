import { describe, expect, it } from 'vitest';
import { isKana } from 'wanakana';
import {
  allTopics,
  buildContentIndex,
  content,
  contentBundle,
  grammarForMilestone,
  kindOfId,
  lookupItem,
  scenariosForMilestone,
  sentenceCoverageGaps,
  sentencesForItem,
  validateContent,
  vocabForMilestone,
  vocabForTopic,
  type ContentBundle,
} from './content';

const clone = (): ContentBundle => JSON.parse(JSON.stringify(contentBundle)) as ContentBundle;
const codes = (b: ContentBundle) => validateContent(b).filter((i) => i.level === 'error').map((i) => i.code);

describe('bundled content', () => {
  it('passes validation with no errors', () => {
    const errors = validateContent().filter((i) => i.level === 'error');
    expect(errors).toEqual([]);
  });

  it('has no warnings for milestones 1-6 content', () => {
    const warnings = validateContent().filter((i) => i.level === 'warning' && !i.code.startsWith('cando-unmeasured'));
    expect(warnings).toEqual([]);
  });

  it('has all ten milestones in order, with measurable can-dos for 1-6', () => {
    expect(content.milestonesInOrder.map((m) => m.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (const m of content.milestonesInOrder.slice(0, 6)) {
      expect(m.canDos.length).toBeGreaterThanOrEqual(5);
      for (const c of m.canDos) expect(c.evidence.length).toBeGreaterThan(0);
    }
    for (const m of content.milestonesInOrder) expect(m.summary.length).toBeGreaterThan(20);
  });

  it('covers basic hiragana and katakana with dakuten, handakuten and yoon', () => {
    for (const script of ['hiragana', 'katakana'] as const) {
      expect(contentBundle.kana.filter((k) => k.script === script).length).toBe(71 + 33);
    }
    expect(content.kana.get('kana:ぬ')?.romaji).toBe('nu');
    expect(content.kana.get('kana:ぬ')?.confusables).toContain('め');
    expect(content.kana.get('kana:シ')?.confusables).toContain('ツ');
    expect(content.kana.get('kana:ソ')?.confusables).toContain('ン');
    expect(content.kana.get('kana:ね')?.confusables).toEqual(expect.arrayContaining(['れ', 'わ']));
    expect(content.kana.get('kana:ぱ')?.romaji).toBe('pa');
    expect(content.kana.get('kana:しゃ')?.romaji).toBe('sha');
  });

  it('has 80-120 vocabulary items for milestones 1-2, all readings kana', () => {
    const early = contentBundle.vocabulary.filter((v) => v.milestones.some((m) => m === 'm:introduce-self' || m === 'm:order-food'));
    expect(early.length).toBeGreaterThanOrEqual(80);
    expect(early.length).toBeLessThanOrEqual(120);
    for (const v of contentBundle.vocabulary) {
      expect(isKana(v.reading), v.id).toBe(true);
      expect(v.hearWhen ?? v.sayWhen, v.id).toBeTruthy();
    }
  });

  it('only ships kanji that appear in vocabulary', () => {
    const used = new Set(contentBundle.vocabulary.flatMap((v) => v.kanji));
    for (const k of contentBundle.kanji) expect(used.has(k.id), k.id).toBe(true);
  });

  it('labels every sentence with provenance and never claims authenticity without a source', () => {
    for (const s of contentBundle.sentences) {
      expect(['authentic', 'human', 'generated']).toContain(s.provenance);
      if (s.provenance === 'authentic') expect(s.sourceRef).toBeDefined();
    }
  });

  it('gives every active item and grammar point in milestones 1-2 at least two sentences', () => {
    expect(sentenceCoverageGaps(content, 2, ['m:introduce-self', 'm:order-food', 'm:shop', 'm:navigate', 'm:casual-conversation', 'm:make-friends'])).toEqual([]);
  });

  it('includes the required scenarios with several accepted answers per learner turn', () => {
    for (const id of ['sc:first-meeting', 'sc:ramen-shop', 'sc:konbini-checkout', 'sc:asking-recommendation']) {
      const sc = content.scenarios.get(id);
      expect(sc, id).toBeDefined();
      const learnerTurns = sc!.turns.filter((t) => t.speaker === 'learner');
      expect(learnerTurns.length).toBeGreaterThan(2);
      expect(learnerTurns.some((t) => (t.accepted?.length ?? 0) >= 3)).toBe(true);
    }
  });
});

describe('content index lookups', () => {
  it('indexes by id and kind', () => {
    expect(lookupItem(content, 'v:raamen')?.kind).toBe('vocab');
    expect(lookupItem(content, 'g:wo-kudasai')?.kind).toBe('grammar');
    expect(lookupItem(content, 'k:食')?.kind).toBe('kanji');
    expect(lookupItem(content, 'kana:ぬ')?.kind).toBe('kana');
    expect(lookupItem(content, 'v:does-not-exist')).toBeNull();
    expect(lookupItem(content, 's:greet-001')).toBeNull();
  });

  it('classifies id prefixes', () => {
    expect(kindOfId('sc:ramen-shop')).toBe('scenario');
    expect(kindOfId('s:food-001')).toBe('sentence');
    expect(kindOfId('kana:あ')).toBe('kana');
    expect(kindOfId('k:食')).toBe('kanji');
    expect(kindOfId('3f2a-uuid')).toBeNull();
  });

  it('looks up by milestone and topic', () => {
    expect(vocabForMilestone(content, 'm:introduce-self').map((v) => v.id)).toContain('v:hajimemashite');
    expect(vocabForMilestone(content, 'm:order-food').map((v) => v.id)).toContain('v:okaikei-onegaishimasu');
    const m2Grammar = grammarForMilestone(content, 'm:order-food').map((g) => g.id);
    expect(m2Grammar).toEqual(content.milestones.get('m:order-food')!.grammarIds);
    expect(m2Grammar.indexOf('g:wo-kudasai')).toBeLessThan(m2Grammar.indexOf('g:counter-tsu'));
    expect(scenariosForMilestone(content, 'm:order-food').length).toBeGreaterThanOrEqual(3);
    expect(vocabForTopic(content, 'gaming').map((v) => v.id)).toContain('v:geemu');
    expect(allTopics(content)).toContain('konbini');
  });

  it('maps items to sentences, including kanji via vocabulary', () => {
    expect(sentencesForItem(content, 'v:okaikei-onegaishimasu').length).toBeGreaterThanOrEqual(2);
    expect(sentencesForItem(content, 'g:de-onegaishimasu').length).toBeGreaterThanOrEqual(2);
    const kanjiSentences = sentencesForItem(content, 'k:願');
    expect(kanjiSentences.length).toBeGreaterThan(5);
    expect(sentencesForItem(content, 'v:nope')).toEqual([]);
  });

  it('indexes vocab forms including alternates', () => {
    expect(content.vocabByForm.get('マンガ')).toEqual(['v:manga']);
    expect(content.vocabByForm.get('ひとつ')).toContain('v:hitotsu');
  });

  it('builds an index from any bundle', () => {
    const idx = buildContentIndex({ kana: [], kanji: [], vocabulary: [], grammar: [], sentences: [], milestones: [], scenarios: [] });
    expect(idx.vocab.size).toBe(0);
    expect(idx.milestonesInOrder).toEqual([]);
  });
});

describe('validateContent catches broken content', () => {
  it('duplicate ids', () => {
    const b = clone();
    b.vocabulary.push({ ...b.vocabulary[0]! });
    expect(codes(b)).toContain('duplicate-id');
  });

  it('bad id prefixes', () => {
    const b = clone();
    b.grammar[0]!.id = 'x:' + b.grammar[0]!.id;
    expect(codes(b)).toContain('bad-id-prefix');
  });

  it('dangling cross-references', () => {
    const b = clone();
    b.vocabulary[0]!.milestones = ['m:nowhere'];
    b.grammar[1]!.prerequisites = ['g:nowhere'];
    b.milestones[0]!.scenarioIds.push('sc:nowhere');
    b.milestones[0]!.canDos[0]!.evidence.push({ itemId: 'v:nowhere', skill: 'recall' });
    const c = codes(b);
    expect(c).toEqual(expect.arrayContaining(['vocab-milestone-missing', 'grammar-prereq-missing', 'milestone-scenario-missing', 'cando-evidence-missing']));
  });

  it('milestone <-> item membership mismatches', () => {
    const b = clone();
    b.milestones[0]!.vocabIds = b.milestones[0]!.vocabIds.slice(1);
    expect(codes(b)).toContain('milestone-vocab-mismatch');
  });

  it('authentic sentences without sourceRef', () => {
    const b = clone();
    b.sentences[0]!.provenance = 'authentic';
    expect(codes(b)).toContain('sentence-authentic-no-source');
  });

  it('token vocab ids that do not exist', () => {
    const b = clone();
    b.sentences[0]!.tokens[0]!.vocabId = 'v:ghost';
    expect(codes(b)).toContain('token-vocab-missing');
  });

  it('tokens that do not join to the sentence', () => {
    const b = clone();
    b.sentences[0]!.ja += 'よ';
    expect(codes(b)).toContain('sentence-token-join');
  });

  it('kanji ids that do not match the written form', () => {
    const b = clone();
    const v = b.vocabulary.find((x) => x.id === 'v:shigoto')!;
    v.kanji = ['k:仕'];
    expect(codes(b)).toContain('vocab-kanji-mismatch');
    const w = b.vocabulary.find((x) => x.id === 'v:betsubetsu')!;
    expect(w.kanji).toEqual(['k:別']); // 々 is an iteration mark, not a kanji id
  });

  it('readings that are not kana', () => {
    const b = clone();
    b.vocabulary[0]!.reading = 'hajimemashite';
    b.sentences[1]!.tokens.find((t) => t.reading)!.reading = '田中';
    const c = codes(b);
    expect(c).toContain('vocab-reading-not-kana');
    expect(c).toContain('token-reading-not-kana');
  });

  it('unknown registers and grammar prerequisite cycles', () => {
    const b = clone();
    (b.sentences[0]!.registers as string[]) = ['posh'];
    const g0 = b.grammar.find((g) => g.id === 'g:x-wa-y-desu')!;
    g0.prerequisites = ['g:ka-question'];
    const c = codes(b);
    expect(c).toContain('bad-register');
    expect(c).toContain('grammar-prereq-cycle');
  });

  it('scenario learner turns without accepted answers', () => {
    const b = clone();
    const turn = b.scenarios[0]!.turns.find((t) => t.speaker === 'learner')!;
    turn.accepted = [];
    expect(codes(b)).toContain('scenario-learner-no-accepted');
  });
});

describe('conversation readings (kana first)', () => {
  it('has readings for every conversation line and answer with kanji', async () => {
    const { contentBundle, scenarioLineTokens } = await import('./content');
    const { learnerText } = await import('./learning/script');
    const kanji = /[㐀-鿿々]/;
    const missing: string[] = [];
    for (const sc of contentBundle.scenarios) {
      for (const t of sc.turns) {
        for (const ja of [t.ja, ...(t.accepted ?? []).map((a) => (typeof a === 'string' ? a : a.ja))]) {
          if (!ja || !kanji.test(ja)) continue;
          const tokens = scenarioLineTokens(ja);
          if (!tokens) missing.push(ja);
          else expect(learnerText(tokens, new Map())).not.toMatch(kanji);
        }
      }
    }
    // If this fails, scenarios.json changed: rerun python -m shizen_media.scenario_readings.
    expect(missing).toEqual([]);
  });
});
