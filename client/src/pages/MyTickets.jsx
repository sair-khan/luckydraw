import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { getError } from '../api/client.js';
import Spinner, { ErrorBox } from '../components/Spinner.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { dateTime } from '../lib/format.js';

export default function MyTickets() {
  const [groups, setGroups] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/tickets/mine')
      .then((res) => setGroups(res.data.groups))
      .catch((err) => setError(getError(err)));
  }, []);

  if (error) return <div className="container-page py-10"><ErrorBox message={error} /></div>;
  if (!groups) return <Spinner label="Loading your tickets..." />;

  return (
    <div className="container-page py-10">
      <h1 className="mb-6 text-3xl font-black">My tickets</h1>

      {groups.length === 0 && (
        <div className="card p-10 text-center">
          <div className="text-5xl">🎟</div>
          <p className="mt-3 text-slate-300">You have not bought any tickets yet.</p>
          <Link to="/" className="btn-primary mt-5">
            Browse draws
          </Link>
        </div>
      )}

      <div className="space-y-5">
        {groups.map((g) => (
          <section key={g.campaign.id} className="card space-y-4 p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <Link to={`/campaigns/${g.campaign.id}`} className="text-xl font-bold hover:text-amber-200">
                  {g.campaign.title}
                </Link>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <StatusBadge status={g.campaign.status} />
                  <span>Draw time: {dateTime(g.campaign.endsAt)}</span>
                  <span>
                    {g.tickets.length} ticket{g.tickets.length === 1 ? '' : 's'}
                  </span>
                </div>
              </div>
              {g.campaign.drawId && (
                <Link to={`/draw/live/${g.campaign.drawId}`} className="btn-gold">
                  {g.campaign.status === 'live' ? '🔴 Join live draw' : 'Open draw room'}
                </Link>
              )}
            </div>

            {g.wins > 0 && (
              <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm font-semibold text-amber-200">
                🎉 Congratulations! {g.wins} of your tickets won a prize.
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {g.tickets.map((t) => (
                <span
                  key={t.id}
                  title={`Order ${t.orderId}`}
                  className={`chip font-mono ${
                    t.isWinner
                      ? 'bg-amber-400 text-slate-900'
                      : t.paymentStatus === 'refunded'
                        ? 'bg-slate-800 text-slate-500 line-through'
                        : 'bg-brand-500/20 text-brand-100'
                  }`}
                >
                  {t.code}
                  {t.isWinner && ' 🏆'}
                </span>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
