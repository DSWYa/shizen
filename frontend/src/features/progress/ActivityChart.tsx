import type { ActivityDay } from '../../hooks/stats';

/** Hand-rolled SVG bar chart of daily activity. Accessible via a visually hidden table. */
export function ActivityChart({ days }: { days: ActivityDay[] }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  const w = 100 / days.length;
  const fmt = (d: Date) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return (
    <figure>
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-32 w-full" aria-hidden="true">
        <line x1="0" x2="100" y1="39.75" y2="39.75" className="stroke-sumi-600" strokeWidth="0.5" vectorEffect="non-scaling-stroke" />
        {days.map((d, i) => {
          const h = d.count === 0 ? 0 : Math.max(2, (d.count / max) * 38);
          return <rect key={d.key} x={i * w + w * 0.18} width={w * 0.64} y={39.5 - h} height={h} rx="0.6" className="fill-fuji-400" />;
        })}
      </svg>
      <figcaption className="mt-2 flex justify-between text-xs text-washi-500">
        <span>{fmt(days[0]!.date)}</span>
        <span>Busiest day: {Math.max(0, ...days.map((d) => d.count))}</span>
        <span>Today</span>
      </figcaption>
      <table className="sr-only">
        <caption>Activities per day</caption>
        <thead><tr><th scope="col">Day</th><th scope="col">Lessons and reviews</th></tr></thead>
        <tbody>{days.map((d) => <tr key={d.key}><td>{fmt(d.date)}</td><td>{d.count}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}
