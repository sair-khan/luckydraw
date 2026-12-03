import { Link } from 'react-router-dom';
import StatusBadge from './StatusBadge.jsx';
import ProgressBar from './ProgressBar.jsx';
import { CountdownText } from './Countdown.jsx';
import { money, num } from '../lib/format.js';

export default function CampaignCard({ campaign }) {
  const grand = [...campaign.prizes].sort((a, b) => a.tier - b.tier)[0];
  const isActive = campaign.status === 'active';

  return (
    <Link
      to={`/campaigns/${campaign.id}`}
      className="card group flex flex-col overflow-hidden transition hover:-translate-y-1 hover:border-brand-500/60"
    >
      <div className="relative flex h-36 items-end bg-gradient-to-br from-brand-700/60 via-slate-900 to-amber-500/20 p-4">
        {campaign.bannerUrl && (
          <img src={campaign.bannerUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-60" />
        )}
        <div className="relative flex w-full items-center justify-between">
          <StatusBadge status={campaign.status} />
          <span className="chip bg-slate-950/70 text-amber-300">{money(campaign.ticketPrice)} / ticket</span>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <h3 className="text-lg font-bold leading-snug group-hover:text-amber-200">{campaign.title}</h3>

        {grand && (
          <p className="text-sm text-slate-300">
            🏆 <span className="font-semibold text-white">{grand.name}</span>
            {campaign.prizes.length > 1 && (
              <span className="text-slate-400"> + {campaign.totalWinners - 1} more prizes</span>
            )}
          </p>
        )}

        <div className="mt-auto space-y-2">
          <ProgressBar value={campaign.ticketsSold} max={campaign.maxTickets} />
          <div className="flex justify-between text-xs text-slate-400">
            <span>
              {num(campaign.ticketsSold)} / {num(campaign.maxTickets)} sold
            </span>
            <span>{isActive ? <CountdownText to={campaign.endsAt} /> : 'Sales closed'}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}
