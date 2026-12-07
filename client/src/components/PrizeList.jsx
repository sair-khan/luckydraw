import { ordinalPrize } from '../lib/format.js';
import Icon from './Icon.jsx';

const tierStyle = (tier) =>
  tier === 1
    ? 'border-amber-400/40 bg-gradient-to-r from-amber-400/15 to-amber-400/[0.03] text-amber-200'
    : tier === 2
      ? 'border-slate-400/30 bg-gradient-to-r from-slate-400/15 to-slate-400/[0.03] text-slate-200'
      : 'border-orange-500/30 bg-gradient-to-r from-orange-500/15 to-orange-500/[0.03] text-orange-200';

export default function PrizeList({ prizes }) {
  const sorted = [...prizes].sort((a, b) => a.tier - b.tier);
  return (
    <ul className="space-y-3">
      {sorted.map((p) => (
        <li
          key={p.id || p.tier}
          className={`flex items-center gap-4 rounded-2xl border p-4 transition hover:-translate-y-0.5 ${tierStyle(p.tier)}`}
        >
          {p.imageUrl ? (
            <img src={p.imageUrl} alt="" className="h-14 w-14 rounded-xl object-cover ring-1 ring-white/10" />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-slate-950/50 ring-1 ring-white/10">
              <Icon name={p.tier === 1 ? 'trophy' : p.tier === 2 ? 'crown' : 'gift'} size={26} />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold uppercase tracking-wider opacity-80">{ordinalPrize(p.tier)}</div>
            <div className="truncate font-semibold text-white">{p.name}</div>
            {p.description && <div className="truncate text-xs opacity-70">{p.description}</div>}
          </div>
          <div className="font-display text-2xl font-black">×{p.quantity}</div>
        </li>
      ))}
    </ul>
  );
}
