import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { getError } from '../api/client.js';
import { getSocket } from '../api/socket.js';
import { useAuth } from '../context/AuthContext.jsx';
import Spinner, { ErrorBox } from '../components/Spinner.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import ProgressBar from '../components/ProgressBar.jsx';
import Countdown from '../components/Countdown.jsx';
import PrizeList from '../components/PrizeList.jsx';
import TicketPurchase from '../components/TicketPurchase.jsx';
import FairnessPanel from '../components/FairnessPanel.jsx';
import VerifyModal from '../components/VerifyModal.jsx';
import WinnersShare from '../components/WinnersShare.jsx';
import { dateTime, money, num, ordinalPrize } from '../lib/format.js';
import Icon from '../components/Icon.jsx';

export default function CampaignDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [showVerify, setShowVerify] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/campaigns/${id}`);
      setData(res.data);
      setError('');
    } catch (err) {
      setError(getError(err));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load, user?.id]);

  // Real-time ticket counter + status changes
  useEffect(() => {
    const socket = getSocket();
    const subscribe = () => socket.emit('subscribe_campaign', id);
    subscribe();
    socket.on('connect', subscribe);

    const onTickets = (p) => {
      if (p.campaignId !== id) return;
      setData((d) =>
        d
          ? { ...d, campaign: { ...d.campaign, ticketsSold: p.ticketsSold, ticketsRemaining: p.ticketsRemaining } }
          : d
      );
    };
    const onStatus = (p) => p.campaignId === id && load();

    socket.on('tickets_update', onTickets);
    socket.on('campaign_status', onStatus);
    return () => {
      socket.emit('unsubscribe_campaign', id);
      socket.off('connect', subscribe);
      socket.off('tickets_update', onTickets);
      socket.off('campaign_status', onStatus);
    };
  }, [id, load]);

  if (error && !data) {
    return (
      <div className="container-page py-10">
        <ErrorBox message={error} />
        <Link to="/" className="btn-ghost mt-4">
          ← Back to draws
        </Link>
      </div>
    );
  }
  if (!data) return <Spinner label="Loading draw..." />;

  const { campaign, draw, winners, myTicketCount } = data;
  const isActive = campaign.status === 'active';
  const canEnterRoom = draw && ['sales_closed', 'live', 'completed'].includes(campaign.status);

  return (
    <div className="container-page py-8">
      <Link to="/" className="mb-4 inline-block text-sm text-slate-400 hover:text-white">
        ← All draws
      </Link>

      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        {/* ---------------- Left column ---------------- */}
        <div className="space-y-6">
          <div className="card overflow-hidden">
            <div className="relative flex min-h-[10rem] items-end bg-gradient-to-br from-brand-700/60 via-slate-900 to-amber-500/20 p-6">
              {campaign.bannerUrl && (
                <img src={campaign.bannerUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-50" />
              )}
              <div className="relative">
                <StatusBadge status={campaign.status} />
                <h1 className="mt-3 text-3xl font-black leading-tight">{campaign.title}</h1>
              </div>
            </div>
            {campaign.description && <p className="whitespace-pre-line p-6 text-slate-300">{campaign.description}</p>}
          </div>

          <section className="card space-y-4 p-6">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Icon name="trophy" size={20} className="text-amber-300" />
              Prizes ({campaign.totalWinners} winners)
            </h2>
            <PrizeList prizes={campaign.prizes} />
          </section>

          {campaign.status === 'completed' && winners.length > 0 && (
            <section className="card space-y-4 p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="flex items-center gap-2 text-lg font-bold">
                  <Icon name="crown" size={20} className="text-amber-300" />
                  Winners
                </h2>
                <WinnersShare campaign={campaign} winners={winners} />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-2">Prize</th>
                      <th className="py-2">Ticket</th>
                      <th className="py-2">Winner</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {winners.map((w) => (
                      <tr key={`${w.prizeTier}-${w.position}`}>
                        <td className="py-2">
                          <span className="font-semibold text-white">{w.prizeName}</span>{' '}
                          <span className="text-xs text-slate-500">
                            {ordinalPrize(w.prizeTier)} #{w.position}
                          </span>
                        </td>
                        <td className="py-2 font-mono text-amber-300">{w.ticketCode}</td>
                        <td className="py-2 text-slate-300">{w.winnerName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <FairnessPanel campaign={campaign} onVerify={() => setShowVerify(true)} />
        </div>

        {/* ---------------- Right column ---------------- */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="card space-y-5 p-6">
            <div className="flex items-end justify-between">
              <div>
                <div className="label">Ticket price</div>
                <div className="text-3xl font-black text-amber-300">{money(campaign.ticketPrice)}</div>
              </div>
              <div className="text-right text-xs text-slate-400">
                {isActive ? 'Draw closes' : 'Closed'}
                <div className="font-semibold text-slate-200">{dateTime(campaign.endsAt)}</div>
              </div>
            </div>

            <div className="space-y-2">
              <ProgressBar value={campaign.ticketsSold} max={campaign.maxTickets} />
              <div className="flex justify-between text-xs text-slate-400">
                <span>{num(campaign.ticketsSold)} sold</span>
                <span>{num(campaign.ticketsRemaining)} left</span>
              </div>
            </div>

            {isActive && <Countdown to={campaign.endsAt} />}

            {myTicketCount > 0 && (
              <div className="rounded-xl bg-brand-500/15 px-4 py-3 text-sm text-brand-100">
                <Icon name="ticket" size={16} className="mr-1.5 inline" />
                You hold <b>{myTicketCount}</b> ticket{myTicketCount === 1 ? '' : 's'} in this draw.{' '}
                <Link to="/my-tickets" className="underline">
                  View
                </Link>
              </div>
            )}
          </div>

          {isActive && (
            <div className="card p-6">
              <h2 className="mb-4 text-lg font-bold">Buy tickets</h2>
              <TicketPurchase campaign={campaign} ownedCount={myTicketCount} />
            </div>
          )}

          {!isActive && (
            <div className="card space-y-3 p-6">
              <h2 className="text-lg font-bold">Live draw room</h2>
              {campaign.status === 'cancelled' && (
                <p className="text-sm text-slate-400">This draw was cancelled and all tickets were refunded.</p>
              )}
              {campaign.status === 'sales_closed' && !draw && (
                <p className="text-sm text-slate-400">Sales are closed. The draw is being prepared...</p>
              )}
              {canEnterRoom && myTicketCount > 0 && (
                <Link to={`/draw/live/${draw.id}`} className="btn-gold w-full py-3">
                  <Icon name={campaign.status === 'live' ? 'radio' : 'eye'} size={16} />
                  {campaign.status === 'live'
                    ? 'Enter the live draw'
                    : campaign.status === 'completed'
                      ? 'View the draw room'
                      : 'Enter the waiting room'}
                </Link>
              )}
              {canEnterRoom && myTicketCount === 0 && (
                <p className="text-sm text-slate-400">
                  <Icon name="lock" size={14} className="mr-1.5 inline" />
                  The live room is only open to people who bought a ticket for this draw.
                  {!user && ' Log in to check your tickets.'}
                </p>
              )}
              {campaign.status === 'completed' && (
                <button className="btn-ghost w-full" onClick={() => setShowVerify(true)}>
                  Verify the result
                </button>
              )}
            </div>
          )}
        </aside>
      </div>

      {showVerify && <VerifyModal campaignId={campaign.id} onClose={() => setShowVerify(false)} />}
    </div>
  );
}
