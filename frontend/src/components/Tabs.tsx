import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from './cx';

export interface TabItem<K extends string> { key: K; label: ReactNode; count?: number }

/**
 * WAI-ARIA tabs (automatic activation). Controlled: pass `value` and `onChange`.
 * Render the active panel with <TabPanel> using the same `idBase`.
 */
export function Tabs<K extends string>({ items, value, onChange, label, idBase, className }: {
  items: TabItem<K>[]; value: K; onChange: (key: K) => void; label: string; idBase?: string; className?: string;
}) {
  const fallback = useId();
  const base = idBase ?? fallback;
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = items.findIndex((t) => t.key === value);
    let next = -1;
    if (e.key === 'ArrowRight') next = (i + 1) % items.length;
    else if (e.key === 'ArrowLeft') next = (i - 1 + items.length) % items.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = items.length - 1;
    if (next < 0) return;
    e.preventDefault();
    onChange(items[next]!.key);
    refs.current[next]?.focus();
  };

  return (
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown}
      className={cx('inline-flex max-w-full gap-1 overflow-x-auto [scrollbar-width:none] rounded-(--radius-control) border border-sumi-600 bg-sumi-850 p-1', className)}>
      {items.map((t, i) => {
        const selected = t.key === value;
        return (
          <button key={t.key} ref={(el) => { refs.current[i] = el; }} type="button" role="tab"
            id={`${base}-tab-${t.key}`} aria-controls={`${base}-panel-${t.key}`} aria-selected={selected} tabIndex={selected ? 0 : -1}
            onClick={() => onChange(t.key)}
            className={cx('inline-flex h-9 items-center gap-1.5 rounded-[0.55rem] px-3 text-sm font-medium whitespace-nowrap transition-colors',
              selected ? 'bg-sumi-700 text-washi-50 shadow-[inset_0_0_0_1px_var(--color-fuji-700)]' : 'text-washi-400 hover:text-washi-100')}>
            {t.label}
            {t.count !== undefined && <span className={cx('tabular-nums text-xs', selected ? 'text-fuji-300' : 'text-washi-500')}>{t.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({ idBase, tabKey, children, className }: { idBase: string; tabKey: string; children: ReactNode; className?: string }) {
  return (
    <div role="tabpanel" id={`${idBase}-panel-${tabKey}`} aria-labelledby={`${idBase}-tab-${tabKey}`} tabIndex={0} className={className}>
      {children}
    </div>
  );
}
