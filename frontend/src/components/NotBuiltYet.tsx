import { Card } from './Card';
import { EmptyState } from './EmptyState';

/** Honest placeholder for a section that has not been implemented yet. */
export function NotBuiltYet({ title, phase }: { title: string; phase: string }) {
  return (
    <section aria-labelledby="not-built-title">
      <h1 id="not-built-title" className="mb-6 text-[1.75rem] font-bold tracking-tight text-washi-50">{title}</h1>
      <Card tone="quiet">
        <EmptyState glyph="未" title="Not built yet">
          This section is planned for {phase}. Nothing here is saved or tracked yet.
        </EmptyState>
      </Card>
    </section>
  );
}
