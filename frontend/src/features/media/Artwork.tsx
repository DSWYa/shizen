import { useState } from 'react';

function hash(text: string): number {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  return h >>> 0;
}

/** Generated cover: a dusk gradient with wave arcs and the title's first character. */
export function PlaceholderArt({ title }: { title: string }) {
  const h = hash(title || '?');
  const hue = 250 + (h % 70); // violet → magenta range
  const hue2 = (hue + 40 + ((h >> 8) % 40)) % 360;
  const glyph = Array.from(title.trim())[0] ?? '？';
  const id = `g${h.toString(36)}`;
  const cx = 30 + ((h >> 4) % 40);
  return (
    <svg viewBox="0 0 160 220" className="h-full w-full" role="img" aria-label={`Generated cover for ${title}`}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={`hsl(${hue} 45% 22%)`} />
          <stop offset="1" stopColor={`hsl(${hue2} 50% 10%)`} />
        </linearGradient>
      </defs>
      <rect width="160" height="220" fill={`url(#${id})`} />
      <circle cx={cx + 70} cy="58" r="26" fill={`hsl(${hue} 70% 75% / 0.18)`} />
      {[0, 1, 2, 3].map((i) => (
        <path
          key={i}
          d={`M -10 ${170 + i * 14} Q 40 ${150 + i * 14} 80 ${170 + i * 14} T 170 ${170 + i * 14}`}
          fill="none"
          stroke={`hsl(${hue} 60% 70% / ${0.25 - i * 0.05})`}
          strokeWidth="1.5"
        />
      ))}
      <text x="80" y="130" textAnchor="middle" fontSize="72" fill={`hsl(${hue} 80% 88% / 0.9)`} fontFamily="'Noto Serif JP', serif">
        {glyph}
      </text>
    </svg>
  );
}

/** Remote artwork when set, falling back to the generated cover if it fails to load. */
export function Artwork({ title, url }: { title: string; url: string | null }) {
  const [failed, setFailed] = useState(false);
  if (url && !failed) {
    return <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={() => setFailed(true)} />;
  }
  return <PlaceholderArt title={title} />;
}
