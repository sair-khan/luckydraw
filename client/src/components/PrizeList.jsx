import { ordinalPrize } from '../lib/format.js';

const tierStyle = (tier) =>
  tier === 1
    ? 'border-amber-400/50 bg-amber-400/10 text-amber-200'
    : tier === 2
      ? 'border-slate-500/50 bg-slate-500/10 text-slate-200'
      : 'border-orange-700/50 bg-orange-700/10 text-orange-200';

export default function PrizeList({ prizes }) {
  const sorted = [...prizes].sort((a, b) => a.tier - b.tier);
  return (
    <ul className="space-y-3">
      {sorted.map((p) => (
        <li key={p.id || p.tier} className={`flex items-center gap-4 rounded-xl border p-4 ${tierStyle(p.tier)}`}>
          {p.imageUrl ? (
            <img src={p.imageUrl} alt="" className="h-14 w-14 rounded-lg object-cover" />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-slate-950/50 text-2xl">
              {p.tier === 1 ? '🏆' : p.tier === 2 ? '🥈' : '🎁'}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold uppercase tracking-wider opacity-80">{ordinalPrize(p.tier)}</div>
            <div className="truncate font-semibold text-white">{p.name}</div>
            {p.description && <div className="truncate text-xs opacity-70">{p.description}</div>}
          </div>
          <div className="text-2xl font-black">×{p.quantity}</div>
        </li>
      ))}
    </ul>
  );
}
