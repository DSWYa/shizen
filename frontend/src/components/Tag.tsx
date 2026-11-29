import type { Provenance, Register } from '@shizen/engine';
import type { ReactNode } from 'react';
import { cx } from './cx';
import { REGISTER_INFO, type PillTone } from './register-info';

export type { PillTone };

const TONES: Record<PillTone, string> = {
  neutral: 'bg-sumi-700 text-washi-300 border-sumi-600',
  fuji: 'bg-fuji-950 text-fuji-300 border-fuji-700/60',
  wakatake: 'bg-wakatake-900 text-wakatake-300 border-wakatake-500/40',
  kohaku: 'bg-kohaku-900 text-kohaku-300 border-kohaku-500/40',
  sora: 'bg-sora-900 text-sora-300 border-sora-500/40',
  beni: 'bg-beni-900 text-beni-300 border-beni-500/40',
};

export function Pill({ tone = 'neutral', children, className, title, icon }: {
  tone?: PillTone; children: ReactNode; className?: string; title?: string; icon?: ReactNode;
}) {
  return (
    <span title={title} className={cx('inline-flex h-6 items-center gap-1 rounded-full border px-2.5 text-xs font-medium leading-none whitespace-nowrap', TONES[tone], className)}>
      {icon}
      {children}
    </span>
  );
}

/** Register label. Every Japanese item shown to the learner should carry one. */
export function RegisterTag({ register, showJapanese = false }: { register: Register; showJapanese?: boolean }) {
  const r = REGISTER_INFO[register];
  return (
    <Pill tone={r.tone} title={r.hint}>
      {r.en}
      {showJapanese && <span lang="ja" className="opacity-70">{r.ja}</span>}
    </Pill>
  );
}

const PROVENANCE: Record<Provenance, { label: string; tone: PillTone; hint: string; mark: string }> = {
  authentic: { label: 'Authentic', tone: 'wakatake', hint: 'Verbatim from real media', mark: '本' },
  human: { label: 'Human-written', tone: 'sora', hint: 'Written by a person for SHIZEN', mark: '人' },
  generated: { label: 'Generated', tone: 'kohaku', hint: 'Practice sentence made by AI or a template. Not a quote.', mark: '作' },
};

/** Where a sentence came from. Required next to every example sentence. */
export function ProvenanceBadge({ provenance, source }: { provenance: Provenance; source?: string }) {
  const p = PROVENANCE[provenance];
  return (
    <Pill tone={p.tone} title={source ? `${p.hint}: ${source}` : p.hint}
      icon={<span lang="ja" aria-hidden="true" className="font-mincho text-[0.85em]">{p.mark}</span>}>
      {p.label}
      {source && <span className="max-w-40 truncate font-normal opacity-75">{source}</span>}
    </Pill>
  );
}
