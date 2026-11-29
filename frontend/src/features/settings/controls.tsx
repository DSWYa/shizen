import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { cx } from '../../components';

/** A settings row: label + help on the left, control on the right (stacked on phones). */
export function Field({ label, help, htmlFor, children, stack = false }: {
  label: string; help?: ReactNode; htmlFor?: string; children: ReactNode; stack?: boolean;
}) {
  return (
    <div className={cx('flex gap-3 py-4 first:pt-0 last:pb-0', stack ? 'flex-col' : 'flex-col sm:flex-row sm:items-center sm:justify-between sm:gap-6')}>
      <div className="min-w-0 sm:max-w-md">
        {htmlFor ? <label htmlFor={htmlFor} className="font-medium text-washi-50">{label}</label> : <p className="font-medium text-washi-50">{label}</p>}
        {help && <div className="mt-0.5 text-sm leading-relaxed text-washi-400">{help}</div>}
      </div>
      <div className={cx(!stack && 'shrink-0')}>{children}</div>
    </div>
  );
}

export function Switch({ id, checked, onChange, label }: { id?: string; checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button id={id} type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={cx('relative inline-flex h-8 w-14 items-center rounded-full border transition-colors',
        checked ? 'border-fuji-500 bg-fuji-600' : 'border-sumi-500 bg-sumi-700')}>
      <span aria-hidden="true" className={cx('inline-block size-6 rounded-full bg-washi-50 shadow transition-transform', checked ? 'translate-x-7' : 'translate-x-0.5')} />
    </button>
  );
}

/**
 * Range input that shows changes immediately but commits after the user pauses,
 * so dragging doesn't queue dozens of sync writes.
 */
export function Slider({ value, onCommit, min, max, step, label, format, id }: {
  value: number; onCommit: (v: number) => void; min: number; max: number; step: number; label: string; format: (v: number) => string; id?: string;
}) {
  const [local, setLocal] = useState(value);
  const [synced, setSynced] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const fallbackId = useId();
  if (value !== synced) { // saved value changed elsewhere (e.g. another tab): follow it
    setSynced(value);
    setLocal(value);
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  const change = (v: number) => {
    setLocal(v);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onCommit(v), 350);
  };
  const pct = ((local - min) / (max - min)) * 100;
  return (
    <div className="flex items-center gap-3">
      <input id={id ?? fallbackId} type="range" min={min} max={max} step={step} value={local} aria-label={label} aria-valuetext={format(local)}
        onChange={(e) => change(Number(e.target.value))}
        style={{ background: `linear-gradient(to right, var(--color-fuji-500) ${pct}%, var(--color-sumi-700) ${pct}%)` }}
        className="h-2 w-full cursor-pointer appearance-none rounded-full accent-fuji-400 sm:w-56" />
      <output htmlFor={id ?? fallbackId} className="min-w-14 shrink-0 text-right text-sm tabular-nums text-washi-100">{format(local)}</output>
    </div>
  );
}
