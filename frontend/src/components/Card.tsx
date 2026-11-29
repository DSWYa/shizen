import type { ComponentPropsWithoutRef, ElementType, ReactNode } from 'react';
import { cx } from './cx';

export type CardTone = 'default' | 'raised' | 'accent' | 'quiet';

const TONES: Record<CardTone, string> = {
  default: 'bg-sumi-800 border-sumi-600/70',
  raised: 'bg-sumi-750 border-sumi-600',
  accent: 'bg-linear-to-br from-fuji-950 via-sumi-800 to-sumi-800 border-fuji-700/50',
  quiet: 'bg-transparent border-sumi-600/70 border-dashed',
};

const PADDING = { none: '', sm: 'p-4', md: 'p-5 sm:p-6', lg: 'p-6 sm:p-8' } as const;

type CardProps<T extends ElementType> = {
  as?: T;
  tone?: CardTone;
  padding?: keyof typeof PADDING;
  children?: ReactNode;
} & Omit<ComponentPropsWithoutRef<T>, 'as' | 'children'>;

/** Rounded surface. Use `as="section"` with an aria-labelledby heading for landmarks. */
export function Card<T extends ElementType = 'div'>({ as, tone = 'default', padding = 'md', className, children, ...rest }: CardProps<T>) {
  const Tag = (as ?? 'div') as ElementType;
  return (
    <Tag className={cx('relative rounded-(--radius-card) border shadow-(--shadow-card)', TONES[tone], PADDING[padding], className as string | undefined)} {...rest}>
      {children}
    </Tag>
  );
}
