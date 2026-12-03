import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { getError } from '../../api/client.js';
import Spinner, { ErrorBox } from '../../components/Spinner.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { dateTime, money, num, percent } from '../../lib/format.js';

export function StatCard({ label, value, hint, tone = 'default' }) {
  const toneClass =
    tone === 'good' ? 'text-emerald-300' : tone === 'bad' ? 'text-rose-300' : tone === 'gold' ? 'text-amber-300' : 'text-white';
  return (
    <div className="card p-5">
      <div className="label">{label}</div>
      <div className={`text-3xl font-black tabular-nums ${toneClass}`}>{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

export default function AdminDashboard() {
  const [overview, setOverview] = useState(null);
  const [campaigns, setCampaigns] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      Promise.all([api.get('/admin/overview'), api.get('/admin/campaigns')])
        .then(([o, c]) => {
          if (cancelled) return;
          setOverview(o.data);
          setCampaigns(c.data.campaigns);
        })
        .catch((err) => !cancelled && setError(getError(err)));
    load();
    const timer = setInterval(load, 15000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  // Prefer the aggregation numbers (live from MongoDB) when a campaign has sales data.
  const financials = useMemo(
    () => new Map((overview?.campaigns || []).map((c) => [c.id, c])),
    [overview]
  );

  if (error) return <div className="container-page py-10"><ErrorBox message={error} /></div>;
  if (!overview || !campaigns) return <Spinner label="Crunching the numbers..." />;

  const t = overview.totals;

  return (
    <div className="container-page space-y-8 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black">Admin dashboard</h1>
          <p className="text-sm text-slate-400">Live financials, calculated with MongoDB aggregations.</p>
        </div>
        <Link to="/admin/campaigns/new" className="btn-gold">
          + New campaign
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total tickets sold" value={num(t.ticketsSold)} hint={`${t.campaigns} reportable campaigns`} />
        <StatCard label="Total revenue" value={money(t.revenue)} tone="gold" hint="tickets sold × ticket price" />
        <StatCard label="Total investment" value={money(t.investment)} hint="sum of all prize costs" />
        <StatCard
          label="Net profit"
          value={money(t.netProfit)}
          tone={t.netProfit >= 0 ? 'good' : 'bad'}
          hint={`margin ${percent(t.profitMargin)}`}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {Object.entries(overview.byStatus).map(([status, count]) => (
          <span key={status} className="inline-flex items-center gap-2 text-sm text-slate-300">
            <StatusBadge status={status} /> {count}
          </span>
        ))}
      </div>

      <section className="card overflow-hidden">
        <div className="border-b border-slate-800 px-6 py-4">
          <h2 className="text-lg font-bold">Campaigns</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-slate-950/40 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-6 py-3">Campaign</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3 text-right">Sold</th>
                <th className="px-3 py-3 text-right">Revenue</th>
                <th className="px-3 py-3 text-right">Investment</th>
                <th className="px-3 py-3 text-right">Net profit</th>
                <th className="px-6 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {campaigns.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-slate-500">
                    No campaigns yet. Create your first one!
                  </td>
                </tr>
              )}
              {campaigns.map((c) => {
                const f = financials.get(c.id);
                const sold = f ? f.ticketsSold : c.ticketsSold;
                const revenue = f ? f.revenue : c.totalRevenue;
                const investment = f ? f.investment : c.totalInvestment;
                const profit = f ? f.netProfit : c.netProfit;
                return (
                  <tr key={c.id} className="hover:bg-slate-800/30">
                    <td className="px-6 py-3">
                      <div className="font-semibold text-white">{c.title}</div>
                      <div className="text-xs text-slate-500">Ends {dateTime(c.endsAt)}</div>
                    </td>
                    <td className="px-3 py-3">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {num(sold)} / {num(c.maxTickets)}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums text-amber-200">{money(revenue)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{money(investment)}</td>
                    <td
                      className={`px-3 py-3 text-right font-bold tabular-nums ${
                        profit >= 0 ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {money(profit)}
                    </td>
                    <td className="px-6 py-3 text-right">
                      <Link to={`/admin/campaigns/${c.id}`} className="btn-ghost px-3 py-1.5">
                        Manage
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
