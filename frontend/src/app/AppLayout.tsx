import { NavLink, Outlet } from 'react-router';

// Minimal shell; Agent A replaces this with the real design system layout.
const NAV = [
  ['/', 'Home'], ['/learn', 'Learn'], ['/review', 'Review'], ['/media', 'Media'],
  ['/vocabulary', 'Vocabulary'], ['/progress', 'Progress'], ['/settings', 'Settings'],
] as const;

export function AppLayout() {
  return (
    <div className="min-h-dvh">
      <nav className="flex gap-4 p-4">
        {NAV.map(([to, label]) => <NavLink key={to} to={to} end={to === '/'}>{label}</NavLink>)}
      </nav>
      <main className="p-4"><Outlet /></main>
    </div>
  );
}
