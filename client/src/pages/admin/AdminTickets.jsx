import { useCallback, useEffect, useState } from 'react';
import api, { getError } from '../../api/client.js';
import Pager from '../../components/Pager.jsx';
import Spinner, { ErrorBox } from '../../components/Spinner.jsx';
import { dateTime, money, num } from '../../lib/format.js';
import Icon from '../../components/Icon.jsx';

export default function AdminTickets() {
  const [campaigns, setCampaigns] = useState([]);
  const [filters, setFilters] = useState({ campaign: '', status: '', winners: false, q: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/admin/campaigns')
      .then((res) => setCampaigns(res.data.campaigns))
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/admin/tickets', {
        params: {
          campaign: filters.campaign || undefined,
          status: filters.status || undefined,
          winners: filters.winners ? 'true' : undefined,
          q: filters.q || undefined,
          page,
        },
      });
      setData(res.data);
      setError('');
    } catch (err) {
      setError(getError(err));
    }
  }, [filters, page]);

  useEffect(() => {
    const t = setTimeout(load, filters.q ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, filters.q]);

  const setF = (k) => (e) => {
    setFilters((f) => ({ ...f, [k]: k === 'winners' ? e.target.checked : e.target.value }));
    setPage(1);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-black">Tickets</h1>
        <p className="text-sm text-slate-400">Every ticket issued across all draws.</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <select className="input w-64" value={filters.campaign} onChange={setF('campaign')} aria-label="Filter by draw">
          <option value="">All draws</option>
          {campaigns.map((c) => (
            <option key={c.id} value={c.id}>{c.title}</option>
          ))}
        </select>
        <select className="input w-40" value={filters.status} onChange={setF('status')} aria-label="Filter by payment status">
          <option value="">Any payment</option>
          <option value="paid">Paid</option>
          <option value="simulated">Demo</option>
          <option value="refunded">Refunded</option>
        </select>
        <input className="input w-56" placeholder="Code, order, name, email..." value={filters.q} onChange={setF('q')} />
        <label className="flex items-center gap-2 text-sm text-slate-300">
          <input type="checkbox" className="h-4 w-4 accent-amber-400" checked={filters.winners} onChange={setF('winners')} />
          Winners only
        </label>
      </div>

      {data && (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="card p-4"><div className="label">Matching tickets</div><div className="text-2xl font-black">{num(data.summary.count)}</div></div>
          <div className="card p-4"><div className="label">Revenue</div><div className="text-2xl font-black text-amber-300">{money(data.summary.revenue)}</div></div>
          <div className="card p-4"><div className="label">Winning tickets</div><div className="text-2xl font-black">{num(data.summary.winners)}</div></div>
        </div>
      )}

      <ErrorBox message={error} />
      {!data && !error && <Spinner label="Loading tickets..." />}

      {data && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-slate-950/40 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Ticket</th>
                  <th className="px-3 py-3">Draw</th>
                  <th className="px-3 py-3">Buyer</th>
                  <th className="px-3 py-3">Order</th>
                  <th className="px-3 py-3 text-right">Price</th>
                  <th className="px-3 py-3">Payment</th>
                  <th className="px-5 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {data.tickets.length === 0 && (
                  <tr><td colSpan={7} className="px-5 py-10 text-center text-slate-500">No tickets match.</td></tr>
                )}
                {data.tickets.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-800/30">
                    <td className="px-5 py-3 font-mono font-semibold text-amber-300">
                      {t.code}
                      {t.isWinner && (
                        <span title="Winning ticket" className="ml-1.5 inline-block align-middle">
                          <Icon name="trophy" size={14} />
                          <span className="sr-only">Winning ticket</span>
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-slate-300">{t.campaign?.title || '-'}</td>
                    <td className="px-3 py-3">
                      <div className="font-semibold text-white">{t.user?.name || '-'}</div>
                      <div className="text-xs text-slate-500">{t.user?.email}</div>
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-slate-400">{t.orderId}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{money(t.pricePaid)}</td>
                    <td className="px-3 py-3">
                      <span className={`chip ${t.paymentStatus === 'refunded' ? 'bg-slate-700/60 text-slate-400' : 'bg-emerald-500/15 text-emerald-300'}`}>
                        {t.paymentStatus}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-400">{dateTime(t.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-slate-800 px-4 pb-3">
            <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
          </div>
        </div>
      )}
    </div>
  );
}
