import { useMemo } from 'react';

const COLORS = ['#a78bfa', '#38bdf8', '#fbbf24', '#f472b6', '#34d399'];

/** One-shot celebratory confetti. Decorative only (aria-hidden); motion is disabled for reduced-motion users via CSS. */
export default function Confetti({ count = 48 }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 1.2,
        size: 6 + Math.random() * 8,
        dx: (Math.random() - 0.5) * 160,
        color: COLORS[i % COLORS.length],
        round: i % 3 === 0,
      })),
    [count]
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden="true">
      {pieces.map((p) => (
        <span
          key={p.id}
          className="absolute top-0 animate-confetti"
          style={{
            left: `${p.left}%`,
            animationDelay: `${p.delay}s`,
            width: p.size,
            height: p.size * 0.6,
            background: p.color,
            borderRadius: p.round ? '9999px' : '2px',
            '--dx': `${p.dx}px`,
          }}
        />
      ))}
    </div>
  );
}
