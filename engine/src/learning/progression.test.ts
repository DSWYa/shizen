import { describe, expect, it } from 'vitest';
import { content } from '../content';
import type { Milestone } from '../types';
import {
  DEFAULT_SCRIPT_THRESHOLDS,
  effectiveScriptStage,
  evaluateCanDo,
  evaluateMilestone,
  introducedItemIds,
  nextMilestone,
  prerequisitesMet,
  scriptStage,
  selectNewItems,
} from './progression';
import { row, userVocab } from './test-helpers';

describe('scriptStage', () => {
  it('follows the default 3/5/8 thresholds', () => {
    expect(DEFAULT_SCRIPT_THRESHOLDS).toEqual({ kanaKanji: 3, furigana: 5, kanji: 8 });
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 20].map((n) => scriptStage(n))).toEqual([
      'kana', 'kana', 'kana', 'kana_kanji', 'kana_kanji', 'furigana', 'furigana', 'furigana', 'kanji', 'kanji',
    ]);
  });

  it('accepts custom thresholds and rejects inconsistent ones', () => {
    expect(scriptStage(2, { kanaKanji: 1, furigana: 2, kanji: 3 })).toBe('furigana');
    expect(scriptStage(4, { kanji: 4 })).toBe('kana_kanji'); // 3/5/4 is not increasing -> defaults
    expect(scriptStage(Number.NaN)).toBe('kana');
  });

  it('shows kana-only words as written', () => {
    expect(effectiveScriptStage(content.vocab.get('v:geemu')!, 0)).toBe('kanji');
    expect(effectiveScriptStage(content.vocab.get('v:shigoto')!, 0)).toBe('kana');
  });
});

describe('selectNewItems', () => {
  it('picks 1-3 items for the active milestone, with at most one grammar point', () => {
    const picks = selectNewItems({ content, activeMilestoneId: 'm:introduce-self', schedule: [] });
    expect(picks.length).toBe(3);
    expect(picks.filter((id) => id.startsWith('g:')).length).toBe(1);
    expect(picks.at(-1)).toBe('g:x-wa-y-desu'); // first grammar point with no prerequisites
    for (const id of picks.filter((p) => p.startsWith('v:'))) {
      expect(content.vocab.get(id)!.milestones).toContain('m:introduce-self');
    }
  });

  it('clamps count and can skip grammar', () => {
    expect(selectNewItems({ content, activeMilestoneId: 'm:order-food', schedule: [], count: 10 }).length).toBe(3);
    const one = selectNewItems({ content, activeMilestoneId: 'm:order-food', schedule: [], count: 0, includeGrammar: false });
    expect(one.length).toBe(1);
    expect(one[0]!.startsWith('v:')).toBe(true);
  });

  it('respects grammar prerequisites', () => {
    // M1 grammar in order: x-wa-y-desu (no prereqs) first.
    const introduced = [row('g:x-wa-y-desu', 'grammar_application')];
    const picks = selectNewItems({ content, activeMilestoneId: 'm:introduce-self', schedule: introduced });
    const g = picks.find((p) => p.startsWith('g:'))!;
    expect(g).not.toBe('g:x-wa-y-desu');
    expect(prerequisitesMet(content, g, introducedItemIds(introduced))).toBe(true);
    // ka-question needs x-wa-y-desu, so without it ka-question is never chosen
    expect(prerequisitesMet(content, 'g:ka-question', new Set())).toBe(false);
    expect(prerequisitesMet(content, 'g:nope', new Set())).toBe(false);
  });

  it('skips introduced and ignored vocab and prefers interests', () => {
    const all = content.milestones.get('m:introduce-self')!.vocabIds;
    const schedule = all.filter((id) => id !== 'v:geemu' && id !== 'v:ongaku' && id !== 'v:eigo').map((id) => row(id, 'recall'));
    const uv = [userVocab('v:eigo', 'ignored')];
    const picks = selectNewItems({ content, activeMilestoneId: 'm:introduce-self', schedule, userVocabulary: uv, includeGrammar: false });
    expect(picks.sort()).toEqual(['v:geemu', 'v:ongaku']);
  });

  it('interest and media exposure change the order', () => {
    const keep = ['v:geemu', 'v:ongaku', 'v:kaishain'];
    const schedule = content.milestones.get('m:introduce-self')!.vocabIds.filter((id) => !keep.includes(id)).map((id) => row(id, 'recall'));
    const opts = { content, activeMilestoneId: 'm:introduce-self', schedule, includeGrammar: false, count: 1 };
    expect(selectNewItems({ ...opts, interests: ['gaming'] })).toEqual(['v:geemu']);
    // Interest is only 20% by default; a learner who turns it up gets their topic first.
    expect(selectNewItems({ ...opts, interests: ['music'] })).toEqual(['v:geemu']);
    expect(selectNewItems({ ...opts, interests: ['music'], weights: { personalInterest: 1 } })).toEqual(['v:ongaku']);
    const watched = selectNewItems({
      content, activeMilestoneId: 'm:order-food', schedule: [], includeGrammar: false, count: 1,
      userVocabulary: [userVocab('v:toriaezu', 'unseen', 40)],
      weights: { mediaExposure: 5 },
    });
    expect(watched).toEqual(['v:toriaezu']);
  });

  it('ranks recognition-only items below production items', () => {
    const picks = selectNewItems({ content, activeMilestoneId: 'm:introduce-self', schedule: [], includeGrammar: false, count: 3 });
    for (const id of picks) expect(content.vocab.get(id)!.intent).toBe('active');
  });

  it('returns [] for unknown or exhausted milestones', () => {
    expect(selectNewItems({ content, activeMilestoneId: 'm:nowhere', schedule: [] })).toEqual([]);
    const m = content.milestones.get('m:order-food')!;
    const schedule = [...m.vocabIds, ...m.grammarIds].map((id) => row(id, 'recall'));
    expect(selectNewItems({ content, activeMilestoneId: 'm:order-food', schedule })).toEqual([]);
  });

  it('ignores tombstoned rows', () => {
    const r = row('v:hajimemashite', 'recall', {}, { deleted_at: '2026-11-02T00:00:00.000Z' });
    expect(introducedItemIds([r]).has('v:hajimemashite')).toBe(false);
  });
});

describe('milestone evaluation', () => {
  const m1 = content.milestones.get('m:introduce-self')!;
  const allEvidenceRows = (stability: number) => m1.canDos.flatMap((c) => c.evidence.map((e) => row(e.itemId, e.skill, { stability })));

  it('is not achieved with no reviews', () => {
    const s = evaluateMilestone(m1, []);
    expect(s.achieved).toBe(false);
    expect(s.progress).toBe(0);
    expect(s.canDos.every((c) => c.measurable && !c.met)).toBe(true);
  });

  it('is achieved when every evidence row is stable enough', () => {
    const s = evaluateMilestone(m1, allEvidenceRows(5));
    expect(s.achieved).toBe(true);
    expect(s.progress).toBe(1);
    expect(nextMilestone(content, allEvidenceRows(5))?.id).toBe('m:order-food');
  });

  it('requires minimum stability, a reviewed state and non-suspended rows', () => {
    expect(evaluateMilestone(m1, allEvidenceRows(1)).achieved).toBe(false);
    expect(evaluateMilestone(m1, allEvidenceRows(1), 0.5).achieved).toBe(true);
    const cd = m1.canDos[0]!;
    const rows = cd.evidence.map((e) => row(e.itemId, e.skill, { stability: 9 }));
    expect(evaluateCanDo(cd, rows).met).toBe(true);
    rows[0] = row(cd.evidence[0]!.itemId, cd.evidence[0]!.skill, { stability: 9 }, { suspended: true });
    const partial = evaluateCanDo(cd, rows);
    expect(partial.met).toBe(false);
    expect(partial.progress).toBeCloseTo((cd.evidence.length - 1) / cd.evidence.length);
    const newRows = cd.evidence.map((e) => row(e.itemId, e.skill, { stability: 9, state: 'new', reps: 0 }));
    expect(evaluateCanDo(cd, newRows).met).toBe(false);
  });

  it('honours per-evidence minStability and uses the latest row per (item, skill)', () => {
    const custom: Milestone = {
      id: 'm:x', order: 99, title: 'x', summary: 'x', grammarIds: [], vocabIds: [], scenarioIds: [],
      canDos: [{ id: 'm:x/cd1', statement: 's', evidence: [{ itemId: 'v:hai', skill: 'recall', minStability: 30 }] }],
    };
    expect(evaluateMilestone(custom, [row('v:hai', 'recall', { stability: 20 })]).achieved).toBe(false);
    const older = row('v:hai', 'recall', { stability: 40 }, { updated_at: '2026-10-01T00:00:00.000Z' });
    const newer = row('v:hai', 'recall', { stability: 10 }, { updated_at: '2026-11-20T00:00:00.000Z' });
    expect(evaluateMilestone(custom, [older, newer]).achieved).toBe(false);
    expect(evaluateMilestone(custom, [newer, { ...older, updated_at: '2026-11-25T00:00:00.000Z' }]).achieved).toBe(true);
  });

  it('treats milestones without evidence as not measurable and not achieved', () => {
    const s = evaluateMilestone(content.milestones.get('m:casual-conversation')!, []);
    expect(s.canDos.every((c) => !c.measurable)).toBe(true);
    expect(s.achieved).toBe(false);
  });
});
