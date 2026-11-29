import type { Register } from '@shizen/engine';

export type PillTone = 'neutral' | 'fuji' | 'wakatake' | 'kohaku' | 'sora' | 'beni';

/** Display copy for each register label. */
export const REGISTER_INFO: Record<Register, { en: string; ja: string; tone: PillTone; hint: string }> = {
  neutral: { en: 'Neutral', ja: '普通', tone: 'neutral', hint: 'Fine in most situations' },
  casual: { en: 'Casual', ja: 'タメ口', tone: 'sora', hint: 'With friends and family' },
  polite: { en: 'Polite', ja: '丁寧', tone: 'wakatake', hint: 'Safe default with strangers and at work' },
  honorific: { en: 'Honorific', ja: '尊敬', tone: 'fuji', hint: 'Raises the other person (keigo)' },
  humble: { en: 'Humble', ja: '謙譲', tone: 'fuji', hint: 'Lowers yourself (keigo)' },
  rough: { en: 'Rough', ja: '乱暴', tone: 'beni', hint: 'Blunt or aggressive; use with care' },
  archaic: { en: 'Archaic', ja: '古語', tone: 'kohaku', hint: 'Old-fashioned; mostly in fiction' },
  stylized: { en: 'Stylized', ja: '役割語', tone: 'kohaku', hint: 'Character speech, not everyday use' },
  anime: { en: 'Anime', ja: 'アニメ', tone: 'kohaku', hint: 'Common in anime, odd in real conversation' },
  service: { en: 'Service', ja: '接客', tone: 'neutral', hint: 'Set phrases used by staff' },
  written: { en: 'Written', ja: '書き言葉', tone: 'neutral', hint: 'Mainly in writing, rarely spoken' },
};
