import { useEffect, useState } from 'react';
import { NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router';
import { cx, Icon, Sheet, SyncStatusIndicator } from '../components';
import { useOutboxCount } from '../hooks/use-learning-data';
import { NAV, navItemFor, pageTitleFor, type NavItem } from './nav';

function Brand() {
  return (
    <NavLink to="/" end className="group flex items-center gap-3 rounded-xl px-2 py-1" aria-label="SHIZEN home">
      <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={36} height={36} className="size-9 rounded-[10px]" />
      <span className="flex flex-col leading-none">
        <span className="text-[0.9375rem] font-bold tracking-[0.2em] text-washi-50">SHIZEN</span>
        <span lang="ja" className="mt-1 font-mincho text-xs tracking-[0.4em] text-washi-400">自然</span>
      </span>
    </NavLink>
  );
}

/** Sync status from the local outbox. Until sign-in exists, everything is local-only. */
function LocalSyncStatus({ compact }: { compact?: boolean }) {
  const pending = useOutboxCount();
  return <SyncStatusIndicator state="local_only" pendingCount={pending ?? 0} compact={compact} />;
}

function SidebarLink({ item }: { item: NavItem }) {
  return (
    <NavLink to={item.to} end={item.to === '/'}
      className={({ isActive }) => cx(
        'group relative flex h-11 items-center gap-3 rounded-xl px-3 text-[0.9375rem] transition-colors',
        isActive ? 'bg-sumi-750 font-medium text-washi-50' : 'text-washi-400 hover:bg-sumi-800 hover:text-washi-100',
      )}>
      {({ isActive }) => (
        <>
          <span aria-hidden="true" className={cx('absolute top-2.5 bottom-2.5 left-0 w-0.5 rounded-full transition-colors', isActive ? 'bg-fuji-400' : 'bg-transparent')} />
          <Icon name={item.icon} className={isActive ? 'text-fuji-300' : undefined} />
          <span className="flex-1">{item.label}</span>
          <span lang="ja" aria-hidden="true" className={cx('font-mincho text-xs transition-opacity', isActive ? 'text-fuji-300/80' : 'opacity-0 group-hover:opacity-60')}>{item.ja}</span>
        </>
      )}
    </NavLink>
  );
}

function Sidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-sumi-600/60 bg-sumi-850 md:flex">
      <div className="px-4 pt-6 pb-8"><Brand /></div>
      <nav aria-label="Main" className="flex-1 px-3">
        <ul className="flex flex-col gap-0.5">
          {NAV.map((item) => <li key={item.to}><SidebarLink item={item} /></li>)}
        </ul>
      </nav>
      <div className="relative px-5 pb-6">
        <div aria-hidden="true" className="pattern-seigaiha pattern-fade-up pointer-events-none absolute inset-x-0 bottom-0 h-40" />
        <div className="relative rounded-xl border border-sumi-600/70 bg-sumi-850/90 p-3 backdrop-blur-sm">
          <LocalSyncStatus />
        </div>
      </div>
    </aside>
  );
}

function TopBar({ title, kanji }: { title: string; kanji?: string }) {
  return (
    <header className="pt-safe sticky top-0 z-20 border-b border-sumi-600/50 bg-sumi-900/85 backdrop-blur-md md:hidden">
      <div className="px-safe flex h-14 items-center justify-between">
        <p className="flex items-baseline gap-2 text-[1.0625rem] font-bold text-washi-50" aria-hidden="true">
          {kanji && <span lang="ja" className="font-mincho text-base text-fuji-300">{kanji}</span>}
          {title}
        </p>
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={28} height={28} className="size-7 rounded-lg" />
      </div>
    </header>
  );
}

function TabLink({ item }: { item: NavItem }) {
  return (
    <NavLink to={item.to} end={item.to === '/'}
      className={({ isActive }) => cx('flex h-full flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium transition-colors',
        isActive ? 'text-washi-50' : 'text-washi-400')}>
      {({ isActive }) => (
        <>
          <span className={cx('grid h-8 w-14 place-items-center rounded-full transition-colors', isActive && 'bg-fuji-900/80 text-fuji-200')}>
            <Icon name={item.icon} className="size-[1.375rem]" />
          </span>
          {item.label}
        </>
      )}
    </NavLink>
  );
}

function TabBar() {
  const [moreOpen, setMoreOpen] = useState(false);
  const { pathname } = useLocation();
  const current = navItemFor(pathname);
  const moreActive = current !== undefined && !current.primary;
  const secondary = NAV.filter((n) => !n.primary);

  return (
    <>
      <nav aria-label="Main" className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-sumi-600/60 bg-sumi-850/95 backdrop-blur-md md:hidden">
        <ul className="grid h-16 grid-cols-5 px-1">
          {NAV.filter((n) => n.primary).map((item) => <li key={item.to}><TabLink item={item} /></li>)}
          <li>
            <button type="button" onClick={() => setMoreOpen(true)} aria-haspopup="dialog" aria-expanded={moreOpen}
              aria-current={moreActive ? 'page' : undefined}
              className={cx('flex h-full w-full flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium', moreActive ? 'text-washi-50' : 'text-washi-400')}>
              <span className={cx('grid h-8 w-14 place-items-center rounded-full', moreActive && 'bg-fuji-900/80 text-fuji-200')}>
                <Icon name={moreActive && current ? current.icon : 'more'} className="size-[1.375rem]" />
              </span>
              {moreActive && current ? current.label : 'More'}
            </button>
          </li>
        </ul>
      </nav>
      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="More">
        <ul className="flex flex-col gap-1">
          {secondary.map((item) => (
            <li key={item.to}>
              <NavLink to={item.to} onClick={() => setMoreOpen(false)}
                className={({ isActive }) => cx('flex h-14 items-center gap-4 rounded-2xl px-4 text-base',
                  isActive ? 'bg-sumi-750 text-washi-50' : 'text-washi-100 active:bg-sumi-750')}>
                <Icon name={item.icon} className="text-fuji-300" />
                <span className="flex-1">{item.label}</span>
                <span lang="ja" aria-hidden="true" className="font-mincho text-sm text-washi-500">{item.ja}</span>
              </NavLink>
            </li>
          ))}
        </ul>
        <div className="mt-4 border-t border-sumi-600/70 px-1 pt-4"><LocalSyncStatus /></div>
      </Sheet>
    </>
  );
}

export function AppLayout() {
  const { pathname } = useLocation();
  const title = pageTitleFor(pathname);
  const item = navItemFor(pathname);

  useEffect(() => {
    document.title = title === 'Home' || title === 'SHIZEN' ? 'SHIZEN 自然' : `${title} · SHIZEN`;
  }, [title]);

  return (
    <div className="min-h-dvh">
      <a href="#main" className="sr-only z-50 rounded-lg bg-fuji-500 px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Skip to content
      </a>
      <Sidebar />
      <TopBar title={title} kanji={item?.ja} />
      <main id="main" tabIndex={-1}
        className="px-safe pb-[calc(6rem+env(safe-area-inset-bottom))] pt-5 outline-none md:ml-64 md:px-10 md:pt-10 md:pb-16">
        <div className="mx-auto w-full max-w-6xl">
          <Outlet />
        </div>
      </main>
      <TabBar />
      <ScrollRestoration />
    </div>
  );
}
