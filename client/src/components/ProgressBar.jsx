export default function ProgressBar({ value, max, className = '' }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div
      className={`h-2.5 w-full overflow-hidden rounded-full bg-slate-800/80 ring-1 ring-inset ring-white/5 ${className}`}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
    >
      <div
        className="h-full rounded-full bg-gradient-to-r from-brand-500 via-indigo-400 to-sky-400 shadow-[0_0_12px_rgba(139,92,246,0.6)] transition-all duration-700"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
