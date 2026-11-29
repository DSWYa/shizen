/** Honest placeholder for a section that has not been implemented yet. */
export function NotBuiltYet({ title, phase }: { title: string; phase: string }) {
  return (
    <section>
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="opacity-70">Not built yet — planned for {phase}.</p>
    </section>
  );
}
