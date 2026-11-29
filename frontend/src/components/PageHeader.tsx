import type { ReactNode } from 'react';
import { cx } from './cx';

/**
 * Page title with a vertical kanji mark in brush-style Mincho. The kanji is the
 * one decorative flourish per page; keep everything around it quiet.
 */
export function PageHeader({ title, kanji, reading, description, action, className }: {
  title: string; kanji: string; reading?: string; description?: ReactNode; action?: ReactNode; className?: string;
}) {
  return (
    <header className={cx('relative mb-6 flex items-end gap-4 sm:mb-8', className)}>
      <span lang="ja" aria-hidden="true" title={reading}
        className="writing-vertical hidden animate-ink-in font-mincho text-[2.5rem] leading-none font-bold text-fuji-300/90 md:block">
        {kanji}
      </span>
      <div className="min-w-0 flex-1">
        {/* On phones the top bar already shows the title, so the h1 is visually hidden there. */}
        <h1 className="sr-only text-[2rem] leading-tight font-bold tracking-tight text-washi-50 md:not-sr-only">{title}</h1>
        {description && <p className="max-w-prose text-[0.9375rem] text-washi-400 md:mt-1.5">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  );
}
