import type { ReactNode } from 'react';
import { cx } from './cx';

/** Heading row for a card or page section, with an optional trailing action. */
export function SectionHeader({ id, title, kanji, description, action, as: H = 'h2', className }: {
  id?: string; title: string; kanji?: string; description?: ReactNode; action?: ReactNode; as?: 'h2' | 'h3'; className?: string;
}) {
  return (
    <div className={cx('mb-4 flex items-start justify-between gap-3', className)}>
      <div className="min-w-0">
        <H id={id} className="flex items-baseline gap-2 text-[1.0625rem] font-bold tracking-tight text-washi-50">
          {kanji && <span lang="ja" aria-hidden="true" className="font-mincho text-base font-medium text-fuji-300">{kanji}</span>}
          {title}
        </H>
        {description && <p className="mt-1 text-sm text-washi-400">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
