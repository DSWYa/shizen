/** Pure helpers that turn local rows into honest summary numbers. No React, no DB. */
import { SKILLS, type ReviewScheduleRow, type Skill } from '@shizen/engine';

/**
 * Rough memory bands from FSRS stability (days until recall probability drops
 * to ~90%). These are display bands, not the engine's mastery evidence.
 */
export const STABILITY_BANDS = { steady: 7, strong: 30 } as const;

export type MasteryBand = 'new' | 'fragile' | 'steady' | 'strong';

export function bandFor(row: Pick<ReviewScheduleRow, 'memory'>): MasteryBand {
  const m = row.memory;
  if (m.state === 'new' || m.reps === 0) return 'new';
  if (m.stability >= STABILITY_BANDS.strong) return 'strong';
  if (m.stability >= STABILITY_BANDS.steady) return 'steady';
  return 'fragile';
}

export type SkillSummary = Record<MasteryBand, number> & { skill: Skill; total: number; due: number };

/** Group schedule rows by skill and count each band. Deleted and suspended rows are skipped. */
export function summarizeBySkill(rows: ReviewScheduleRow[], nowIso: string): SkillSummary[] {
  const out = new Map<Skill, SkillSummary>(SKILLS.map((s) => [s, { skill: s, total: 0, due: 0, new: 0, fragile: 0, steady: 0, strong: 0 }]));
  for (const r of rows) {
    if (r.deleted_at || r.suspended) continue;
    const s = out.get(r.skill);
    if (!s) continue;
    s.total += 1;
    s[bandFor(r)] += 1;
    if (r.memory.state !== 'new' && r.memory.due <= nowIso) s.due += 1;
  }
  return [...out.values()];
}

/** Bar segments for a skill summary, strongest first. Class names use design tokens. */
export function bandSegments(s: SkillSummary) {
  return [
    { key: 'strong', label: 'Strong', count: s.strong, className: 'bg-wakatake-500' },
    { key: 'steady', label: 'Steady', count: s.steady, className: 'bg-fuji-400' },
    { key: 'fragile', label: 'Fragile', count: s.fragile, className: 'bg-kohaku-500' },
    { key: 'new', label: 'New', count: s.new, className: 'bg-sumi-500' },
  ];
}

/** Local calendar day key, e.g. "2026-11-29". */
export function dayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export interface ActivityDay { key: string; date: Date; count: number }

/** Count timestamps per local day for the last `days` days, oldest first, ending today. */
export function activityByDay(timestamps: string[], days: number, now: Date): ActivityDay[] {
  const counts = new Map<string, number>();
  for (const t of timestamps) {
    const k = dayKey(new Date(t));
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const result: ActivityDay[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = dayKey(d);
    result.push({ key, date: d, count: counts.get(key) ?? 0 });
  }
  return result;
}

export const SKILL_LABELS: Record<Skill, { en: string; ja: string; hint: string }> = {
  reading: { en: 'Reading', ja: '読む', hint: 'Understanding it in text' },
  listening: { en: 'Listening', ja: '聞く', hint: 'Understanding it when heard' },
  recall: { en: 'Recall', ja: '思い出す', hint: 'Remembering meaning and form without cues' },
  written_production: { en: 'Writing', ja: '書く', hint: 'Using it in a new typed sentence' },
  spoken_production: { en: 'Speaking', ja: '話す', hint: 'Saying it aloud' },
  grammar_application: { en: 'Grammar in use', ja: '文法', hint: 'Applying a pattern in a new context' },
  handwriting: { en: 'Handwriting', ja: '手書き', hint: 'Writing kana by hand from memory' },
};

/** "v:taberu" -> "taberu". Used only when curriculum content isn't available. */
export function idLabel(itemId: string): string {
  const i = itemId.indexOf(':');
  return i >= 0 ? itemId.slice(i + 1) : itemId;
}
