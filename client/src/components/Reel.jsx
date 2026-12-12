/**
 * Slot-machine style number display used in the live draw room.
 * Purely presentational: the number it shows is whatever the server broadcast (`value`).
 * The "spin" is a visual flicker only; it never picks or influences a winner.
 */
export default function Reel({ value, digits = 4, spinning = false, locked = false }) {
  const text = String(value ?? 0).padStart(digits, '0');
  return (
    <div
      className="flex justify-center gap-2 sm:gap-3"
      role="img"
      aria-label={locked ? `Winning ticket number ${Number(value) || 0}` : 'Numbers are spinning'}
    >
      {text.split('').map((digit, i) => (
        <div
          key={i}
          className={`relative flex h-20 w-14 items-center justify-center overflow-hidden rounded-2xl border font-display text-4xl font-black tabular-nums sm:h-28 sm:w-20 sm:text-6xl ${
            locked
              ? 'animate-pop border-amber-200/80 bg-gradient-to-b from-amber-200 to-amber-400 text-slate-900 shadow-glowGold'
              : 'border-white/15 bg-gradient-to-b from-slate-800 to-slate-950 text-white shadow-glow'
          } ${spinning && !locked ? 'animate-flicker' : ''}`}
        >
          {/* glass highlight + centre line, like a real reel window */}
          <span className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/15 to-transparent" />
          <span className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/20" />
          <span className="relative">{digit}</span>
        </div>
      ))}
    </div>
  );
}
