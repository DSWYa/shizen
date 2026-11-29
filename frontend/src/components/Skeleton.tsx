import { cx } from './cx';

/** Loading placeholder. Shown while local data loads so screens never flash a fake 0. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cx('animate-pulse rounded-lg bg-sumi-700/70', className)} />;
}

export function LoadingText({ label = 'Loading' }: { label?: string }) {
  return <span className="sr-only" role="status">{label}…</span>;
}
