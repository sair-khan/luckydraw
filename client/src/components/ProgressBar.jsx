export default function ProgressBar({ value, max, className = '' }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className={`h-2.5 w-full overflow-hidden rounded-full bg-slate-800 ${className}`}>
      <div
        className="h-full rounded-full bg-gradient-to-r from-brand-500 to-amber-300 transition-all duration-700"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
