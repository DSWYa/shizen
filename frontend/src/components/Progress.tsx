import type { ReactNode } from 'react';
import { cx } from './cx';

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

/** Circular progress. `value` is 0-1. The label is announced to screen readers. */
export function ProgressRing({ value, size = 64, stroke = 6, label, children, className }: {
  value: number; size?: number; stroke?: number; label: string; children?: ReactNode; className?: string;
}) {
  const v = clamp01(value);
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className={cx('relative inline-grid shrink-0 place-items-center', className)} style={{ width: size, height: size }}
      role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-sumi-700" />
        {v > 0 && (
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round"
            strokeDasharray={c} strokeDashoffset={c * (1 - v)}
            className="stroke-fuji-400 transition-[stroke-dashoffset] duration-700 ease-(--ease-ink)" />
        )}
      </svg>
      {children && <div className="absolute inset-0 grid place-items-center text-sm font-medium">{children}</div>}
    </div>
  );
}

const BAR_FILL = { fuji: 'bg-fuji-400', wakatake: 'bg-wakatake-500', kohaku: 'bg-kohaku-500' } as const;

/** Linear progress. `value` is 0-1. */
export function ProgressBar({ value, label, tone = 'fuji', className }: {
  value: number; label: string; tone?: keyof typeof BAR_FILL; className?: string;
}) {
  const v = clamp01(value);
  return (
    <div className={cx('h-2 w-full overflow-hidden rounded-full bg-sumi-700', className)}
      role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)}>
      <div className={cx('h-full rounded-full transition-[width] duration-700 ease-(--ease-ink)', BAR_FILL[tone])} style={{ width: `${v * 100}%` }} />
    </div>
  );
}

export interface Segment { key: string; label: string; count: number; className: string }

/** Stacked horizontal bar for a distribution (e.g. new / fragile / steady / strong). */
export function SegmentedBar({ segments, label, className }: { segments: Segment[]; label: string; className?: string }) {
  const total = segments.reduce((s, x) => s + x.count, 0);
  const description = segments.map((s) => `${s.label}: ${s.count}`).join(', ');
  return (
    <div className={cx('flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-sumi-700', className)} role="img" aria-label={`${label}. ${description}`}>
      {total > 0 && segments.filter((s) => s.count > 0).map((s) => (
        <div key={s.key} className={cx('h-full', s.className)} style={{ width: `${(s.count / total) * 100}%` }} />
      ))}
    </div>
  );
}
