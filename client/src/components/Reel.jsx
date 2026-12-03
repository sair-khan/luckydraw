/** Slot-machine style number display used in the live draw room. */
export default function Reel({ value, digits = 4, spinning = false, locked = false }) {
  const text = String(value ?? 0).padStart(digits, '0');
  return (
    <div className="flex justify-center gap-2 sm:gap-3">
      {text.split('').map((digit, i) => (
        <div
          key={i}
          className={`flex h-20 w-14 items-center justify-center rounded-2xl border text-4xl font-black tabular-nums sm:h-28 sm:w-20 sm:text-6xl ${
            locked
              ? 'animate-pop border-amber-200 bg-amber-400 text-slate-900 shadow-glow'
              : 'border-slate-700 bg-slate-900 text-white'
          } ${spinning && !locked ? 'animate-flicker' : ''}`}
        >
          {digit}
        </div>
      ))}
    </div>
  );
}
