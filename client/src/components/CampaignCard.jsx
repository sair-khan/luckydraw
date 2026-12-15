import { Link } from 'react-router-dom';
import StatusBadge from './StatusBadge.jsx';
import ProgressBar from './ProgressBar.jsx';
import Icon from './Icon.jsx';
import { CountdownText } from './Countdown.jsx';
import { money, num } from '../lib/format.js';

export default function CampaignCard({ campaign }) {
  const grand = [...campaign.prizes].sort((a, b) => a.tier - b.tier)[0];
  const isActive = campaign.status === 'active';
  const canBuy = isActive && campaign.ticketsRemaining > 0;
  const isLive = campaign.status === 'live';

  // Every card has the same height and width. Only the Buy Ticket button is clickable, not the rest of the card.
  return (
    <div
      className={`card card-hover group flex h-full flex-col overflow-hidden ${
        isLive ? 'border-rose-400/40 shadow-[0_0_40px_-12px_rgba(244,63,94,0.55)]' : ''
      }`}
    >
      <div className="flex flex-1 flex-col">
        <div className="relative flex h-40 shrink-0 items-end overflow-hidden bg-gradient-to-br from-brand-700/70 via-indigo-900/60 to-sky-700/30 p-4">
          {/* Decorative aurora orbs so campaigns without a banner still look rich */}
          <div className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-brand-400/30 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-12 left-6 h-28 w-28 rounded-full bg-sky-400/20 blur-2xl" />
          {campaign.bannerUrl ? (
            <img
              src={campaign.bannerUrl}
              alt=""
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover opacity-70 transition duration-500 group-hover:scale-105"
            />
          ) : (
            <Icon name="trophy" size={64} strokeWidth={1.1} className="absolute right-5 top-5 text-white/15" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/10 to-transparent" />
          <div className="relative flex w-full items-center justify-between gap-2">
            <StatusBadge status={campaign.status} />
            <span className="chip border border-white/10 bg-slate-950/70 text-slate-100 backdrop-blur">
              {money(campaign.ticketPrice)} / ticket
            </span>
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-3 p-5">
          {/* Fixed room for two title lines and the prize line, so cards line up even when texts differ in length. */}
          <h3 className="line-clamp-2 min-h-[3.25rem] text-lg font-bold leading-snug text-white" title={campaign.title}>
            {campaign.title}
          </h3>

          <div className="min-h-[2.5rem]">
            {grand && (
              <p className="flex items-start gap-2 text-sm text-slate-300">
                <Icon name="trophy" size={16} className="mt-0.5 shrink-0 text-amber-300" />
                <span className="line-clamp-2">
                  <span className="font-semibold text-white">{grand.name}</span>
                  {campaign.prizes.length > 1 && (
                    <span className="text-slate-400"> + {campaign.totalWinners - 1} more prizes</span>
                  )}
                </span>
              </p>
            )}
          </div>

          <div className="mt-auto space-y-2 pt-2">
            <ProgressBar value={campaign.ticketsSold} max={campaign.maxTickets} />
            <div className="flex justify-between text-xs text-slate-400">
              <span>
                {num(campaign.ticketsSold)} / {num(campaign.maxTickets)} sold
              </span>
              <span className="inline-flex items-center gap-1">
                <Icon name="clock" size={12} />
                {isActive ? <CountdownText to={campaign.endsAt} /> : 'Sales closed'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Same button slot on every card, so the bottoms line up. */}
      <div className="px-5 pb-5">
        {canBuy ? (
          <Link to={`/buy/${campaign.id}`} className="btn-gold w-full py-3">
            <Icon name="ticket" size={18} />
            Buy Ticket
          </Link>
        ) : (
          <button type="button" className="btn-ghost w-full py-3" disabled>
            <Icon name="ticket" size={18} />
            {isLive ? 'Draw in progress' : isActive ? 'Sold out' : 'Sales closed'}
          </button>
        )}
      </div>
    </div>
  );
}
