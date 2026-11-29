import type { IconName } from '../components';

export interface NavItem {
  to: string;
  label: string;
  /** Small Japanese gloss shown beside the label. */
  ja: string;
  icon: IconName;
  /** Shown in the phone tab bar; the rest go under "More". */
  primary: boolean;
}

export const NAV: NavItem[] = [
  { to: '/', label: 'Home', ja: '今日', icon: 'home', primary: true },
  { to: '/learn', label: 'Learn', ja: '学ぶ', icon: 'learn', primary: true },
  { to: '/review', label: 'Review', ja: '復習', icon: 'review', primary: true },
  { to: '/media', label: 'Media', ja: '観る', icon: 'media', primary: true },
  { to: '/vocabulary', label: 'Vocabulary', ja: '言葉', icon: 'vocabulary', primary: false },
  { to: '/progress', label: 'Progress', ja: '歩み', icon: 'progress', primary: false },
  { to: '/settings', label: 'Settings', ja: '設定', icon: 'settings', primary: false },
];

/** The nav item for a pathname (relative to the router basename). */
export function navItemFor(pathname: string): NavItem | undefined {
  const seg = '/' + (pathname.split('/').filter(Boolean)[0] ?? '');
  return NAV.find((n) => n.to === seg);
}

export function pageTitleFor(pathname: string): string {
  if (pathname.startsWith('/auth')) return 'Sign in';
  return navItemFor(pathname)?.label ?? 'SHIZEN';
}
