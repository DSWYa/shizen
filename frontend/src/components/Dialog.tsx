import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cx } from './cx';
import { Icon } from './Icon';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  /** "sheet" docks to the bottom edge on phones (and centres on wider screens). */
  variant?: 'dialog' | 'sheet';
  className?: string;
}

/**
 * Modal built on native <dialog>: focus trapping, Esc to close and inert
 * background come from the browser. Clicking the backdrop closes it too.
 */
export function Dialog({ open, onClose, title, description, children, variant = 'dialog', className }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      if (typeof d.showModal === 'function') d.showModal();
      else d.setAttribute('open', '');
    } else if (!open && d.open) {
      if (typeof d.close === 'function') d.close();
      else d.removeAttribute('open');
    }
  }, [open]);

  const sheet = variant === 'sheet';
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className={cx(
        'm-auto max-h-[85dvh] w-full overflow-hidden border border-sumi-600 bg-sumi-800 p-0 text-washi-100 shadow-2xl backdrop:bg-transparent',
        sheet
          ? 'mb-0 max-w-none rounded-t-[1.75rem] sm:mb-auto sm:max-w-md sm:rounded-(--radius-card) open:animate-sheet-up sm:open:animate-rise'
          : 'max-w-md rounded-(--radius-card) open:animate-rise',
        className,
      )}
    >
      {open && (
        <div className={cx('flex max-h-[85dvh] flex-col', sheet && 'pb-safe')}>
          {sheet && <div aria-hidden="true" className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-sumi-500 sm:hidden" />}
          <div className="flex items-start justify-between gap-4 px-5 pt-4 pb-2">
            <div>
              <h2 id={titleId} className="text-lg font-bold text-washi-50">{title}</h2>
              {description && <p id={descId} className="mt-1 text-sm text-washi-400">{description}</p>}
            </div>
            <button type="button" onClick={onClose} aria-label="Close"
              className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-washi-400 hover:bg-sumi-700 hover:text-washi-50">
              <Icon name="close" />
            </button>
          </div>
          <div className="overflow-y-auto px-5 pb-5">{children}</div>
        </div>
      )}
    </dialog>
  );
}

/** Bottom sheet on phones; centred dialog on larger screens. */
export function Sheet(props: Omit<DialogProps, 'variant'>) {
  return <Dialog {...props} variant="sheet" />;
}
