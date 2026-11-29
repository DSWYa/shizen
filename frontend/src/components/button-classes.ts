import { cx } from './cx';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-fuji-500 text-white hover:bg-fuji-400 active:bg-fuji-600 shadow-(--shadow-glow)',
  secondary: 'bg-sumi-700 text-washi-50 border border-sumi-500 hover:bg-sumi-600 hover:border-fuji-700',
  ghost: 'text-washi-300 hover:text-washi-50 hover:bg-sumi-750',
  danger: 'bg-beni-900 text-beni-300 border border-beni-500/40 hover:bg-beni-500/20',
};
const SIZES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-sm gap-1.5',
  md: 'h-11 px-4 text-[0.9375rem] gap-2',
  lg: 'h-13 px-6 text-base gap-2.5',
};

/** Button styling, also usable on links or other elements. */
export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className?: string) {
  return cx(
    'inline-flex select-none items-center justify-center rounded-(--radius-control) font-medium whitespace-nowrap',
    'transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none',
    VARIANTS[variant], SIZES[size], className,
  );
}
