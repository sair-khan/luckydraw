import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { getError } from '../../api/client.js';
import Spinner, { ErrorBox } from '../../components/Spinner.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import TrendChart from '../../components/TrendChart.jsx';
import Icon from '../../components/Icon.jsx';
import { Skeleton, StatSkeleton } from '../../components/Skeleton.jsx';
import { dateTime, money, num, percent } from '../../lib/format.js';

export function StatCard({ label, value, hint, tone = 'default', icon }) {
  const toneClass =
    tone === 'good' ? 'text-emerald-300' : tone === 'bad' ? 'text-rose-300' : tone === 'gold' ? 'text-amber-300' : 'text-white';
  return (
    <div className="card card-hover min-w-0 p-4 sm:p-5">
      <div className="mb-1 flex items-center justify-between gap-2">
        <div className="label !mb-0">{label}</div>
        {icon && (
          <span className="icon-tile h-8 w-8 rounded-lg">
            <Icon name={icon} size={16} />
          </span>
        )}
      </div>
      <div className={`break-words text-xl font-black tabular-nums sm:text-3xl ${toneClass}`}>{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

/** ▲ up / ▼ down chip. `change` is a fraction (0.12 = +12%) or null when there is nothing to compare. */
function TrendChip({ change, className = '' }) {
  if (change == null) {
    return <span className={`chip bg-slate-700/60 text-slate-300 ${className}`}>New</span>;
  }
  const pct = `${Math.abs(change * 100).toFixed(1)}%`;
  if (Math.abs(change) < 0.0005) {
    return <span className={`chip bg-slate-700/60 text-slate-300 ${className}`}>● No change</span>;
  }
  return change > 0 ? (
    <span className={`chip bg-emerald-500/15 text-emerald-300 ${className}`}>▲ {pct}</span>
  ) : (
    <span className={`chip bg-rose-500/20 text-rose-300 ${className}`}>▼ {pct}</span>
  );
}

const RANGES = [7, 30, 90];
const METRICS = [
  { id: 'revenue', label: 'Revenue' },
  { id: 'tickets', label: 'Tickets' },
];

function Segmented({ options, value, onChange, getLabel }) {
  return (
    <div className="flex gap-1 rounded-xl border border-slate-800 bg-slate-950/60 p-1">
      {options.map((o) => {
        const id = typeof o === 'object' ? o.id : o;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onChange(id)}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
              value === id ? 'bg-aurora-gradient text-white shadow-glow' : 'text-slate-400 hover:text-white'
            }`}
          >
            {getLabel(o)}
          </button>
        );
      })}
    </div>
  );
}

function TrendSection() {
  const [days, setDays] = useState(30);
  const [metric, setMetric] = useState('revenue');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const load = () =>
      api
        .get('/admin/trends', { params: { days, tz } })
        .then((res) => {
          if (cancelled) return;
          setData(res.data);
          setError('');
        })
        .catch((err) => !cancelled && setError(getError(err)));
    load();
    const timer = setInterval(load, 30000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [days]);

  const fmt = metric === 'revenue' ? (v) => money(v) : (v) => num(v);
  const axisFmt =
    metric === 'revenue'
      ? (v) => new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(v)
      : (v) => num(Math.round(v));

  const points = useMemo(
    () => (data ? data.series.map((d) => ({ date: d.date, value: d[metric] })) : []),
    [data, metric]
  );
  const change = data ? data.change[metric] : null;
  const tone = change != null && change < 0 ? 'down' : 'up';

  return (
    <section className="card space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Sales trend</h2>
          <p className="text-xs text-slate-500">Is business going up or down? Compared with the period before.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Segmented options={METRICS} value={metric} onChange={setMetric} getLabel={(o) => o.label} />
          <Segmented options={RANGES} value={days} onChange={setDays} getLabel={(d) => `${d}D`} />
        </div>
      </div>

      <ErrorBox message={error} />
      {!data && !error && <Spinner label="Loading trend..." />}

      {data && (
        <>
          <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
            <div>
              <div className="label">Last {data.days} days</div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-3xl font-black tabular-nums text-white">{fmt(data.current[metric])}</span>
                <TrendChip change={change} />
              </div>
            </div>
            <div className="text-sm text-slate-400">
              <div className="label">Previous {data.days} days</div>
              <span className="font-semibold tabular-nums text-slate-200">{fmt(data.previous[metric])}</span>
            </div>
          </div>

          <TrendChart points={points} format={axisFmt} tone={tone} />

          <div>
            <h3 className="mb-2 text-sm font-bold">Draw momentum · last 7 days vs the 7 before</h3>
            {data.campaigns.length === 0 ? (
              <p className="text-sm text-slate-500">No ticket sales in the last two weeks.</p>
            ) : (
              <ul className="divide-y divide-slate-800 rounded-xl border border-slate-800">
                {data.campaigns.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                    <Link to={`/admin/campaigns/${c.id}`} className="min-w-0 flex-1 truncate font-semibold hover:text-amber-300">
                      {c.title}
                    </Link>
                    <span className="text-xs tabular-nums text-slate-400">
                      {num(c.recent)} tickets <span className="text-slate-600">(before: {num(c.earlier)})</span>
                    </span>
                    <TrendChip change={c.change} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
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

  if (error) return <ErrorBox message={error} />;
  if (!overview || !campaigns)
    return (
      <div className="space-y-6" role="status" aria-label="Loading dashboard">
        <Skeleton className="h-9 w-64" />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <StatSkeleton key={i} />
          ))}
        </div>
        <Skeleton className="h-80 w-full" />
      </div>
    );

  const t = overview.totals;

  const rows = campaigns.map((c) => {
    const f = financials.get(c.id);
    return {
      c,
      sold: f ? f.ticketsSold : c.ticketsSold,
      revenue: f ? f.revenue : c.totalRevenue,
      investment: f ? f.investment : c.totalInvestment,
      profit: f ? f.netProfit : c.netProfit,
    };
  });

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black sm:text-3xl">Admin dashboard</h1>
          <p className="text-sm text-slate-400">Live financials, calculated with MongoDB aggregations.</p>
        </div>
        <Link to="/admin/campaigns/new" className="btn-gold">
          + New campaign
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard icon="ticket" label="Total tickets sold" value={num(t.ticketsSold)} hint={`${t.campaigns} reportable campaigns`} />
        <StatCard icon="wallet" label="Total revenue" value={money(t.revenue)} tone="gold" hint="tickets sold × ticket price" />
        <StatCard icon="gift" label="Total investment" value={money(t.investment)} hint="sum of all prize costs" />
        <StatCard
          icon="trendingUp"
          label="Net profit"
          value={money(t.netProfit)}
          tone={t.netProfit >= 0 ? 'good' : 'bad'}
          hint={`margin ${percent(t.profitMargin)}`}
        />
      </div>

      <TrendSection />

      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {Object.entries(overview.byStatus).map(([status, count]) => (
          <span key={status} className="inline-flex items-center gap-2 text-sm text-slate-300">
            <StatusBadge status={status} /> {count}
          </span>
        ))}
      </div>

      <section className="card overflow-hidden">
        <div className="border-b border-slate-800 px-4 py-4 sm:px-6">
          <h2 className="text-lg font-bold">Campaigns</h2>
        </div>

        {rows.length === 0 && (
          <p className="px-6 py-10 text-center text-slate-500">No campaigns yet. Create your first one!</p>
        )}

        {/* Phones and small tablets: one card per campaign */}
        <ul className="divide-y divide-slate-800 md:hidden">
          {rows.map(({ c, sold, revenue, investment, profit }) => (
            <li key={c.id} className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-semibold text-white">{c.title}</div>
                  <div className="text-xs text-slate-500">Ends {dateTime(c.endsAt)}</div>
                </div>
                <StatusBadge status={c.status} />
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">Sold</dt>
                  <dd className="font-semibold tabular-nums">
                    {num(sold)} / {num(c.maxTickets)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">Revenue</dt>
                  <dd className="font-semibold tabular-nums text-amber-200">{money(revenue)}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">Investment</dt>
                  <dd className="font-semibold tabular-nums">{money(investment)}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-500">Net profit</dt>
                  <dd className={`font-bold tabular-nums ${profit >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                    {money(profit)}
                  </dd>
                </div>
              </dl>
              <Link to={`/admin/campaigns/${c.id}`} className="btn-ghost w-full">
                Manage
              </Link>
            </li>
          ))}
        </ul>

        {/* Tablets and desktops: table */}
        {rows.length > 0 && (
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[720px] text-left text-sm">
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
                {rows.map(({ c, sold, revenue, investment, profit }) => (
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
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
