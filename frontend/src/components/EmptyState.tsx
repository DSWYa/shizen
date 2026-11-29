import type { ReactNode } from 'react';
import { cx } from './cx';

/** Honest empty / first-run state: say what is missing and what to do next. */
export function EmptyState({ glyph, title, children, action, compact = false, className }: {
  glyph?: string; title: string; children?: ReactNode; action?: ReactNode; compact?: boolean; className?: string;
}) {
  return (
    <div className={cx('flex gap-4', compact ? 'items-start' : 'flex-col items-center px-4 py-8 text-center', className)}>
      {glyph && (
        <span lang="ja" aria-hidden="true"
          className={cx('grid shrink-0 place-items-center rounded-full border border-sumi-600 bg-sumi-850 font-mincho text-fuji-300',
            compact ? 'size-10 text-lg' : 'size-16 text-2xl')}>
          {glyph}
        </span>
      )}
      <div className={cx('min-w-0', !compact && 'max-w-sm')}>
        <p className="font-medium text-washi-50">{title}</p>
        {children && <div className="mt-1 text-sm leading-relaxed text-washi-400">{children}</div>}
        {action && <div className={cx('mt-4', !compact && 'flex justify-center')}>{action}</div>}
      </div>
    </div>
  );
}
