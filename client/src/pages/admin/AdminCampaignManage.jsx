import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import api, { getError } from '../../api/client.js';
import { getSocket } from '../../api/socket.js';
import Spinner, { ErrorBox } from '../../components/Spinner.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import ProgressBar from '../../components/ProgressBar.jsx';
import FairnessPanel from '../../components/FairnessPanel.jsx';
import VerifyModal from '../../components/VerifyModal.jsx';
import WinnersShare from '../../components/WinnersShare.jsx';
import { StatCard } from './AdminDashboard.jsx';
import { dateTime, money, num, ordinalPrize, percent } from '../../lib/format.js';
import Icon from '../../components/Icon.jsx';

function SalesChart({ days }) {
  if (!days || days.length === 0) {
    return <p className="text-sm text-slate-500">No sales yet.</p>;
  }
  const max = Math.max(...days.map((d) => d.tickets), 1);
  return (
    <div className="flex h-40 items-end gap-2 overflow-x-auto">
      {days.map((d) => (
        <div key={d.date} className="flex min-w-[44px] flex-1 flex-col items-center gap-1">
          <span className="text-[10px] text-slate-400">{d.tickets}</span>
          <div
            className="w-full rounded-t-md bg-gradient-to-t from-brand-600 to-amber-300"
            style={{ height: `${Math.max(6, (d.tickets / max) * 100)}%` }}
            title={`${d.date}: ${d.tickets} tickets, ${money(d.revenue)}`}
          />
          <span className="text-[10px] text-slate-500">{d.date.slice(5)}</span>
        </div>
      ))}
    </div>
  );
}

export default function AdminCampaignManage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [showVerify, setShowVerify] = useState(false);
  const [reopenAt, setReopenAt] = useState(null); // null = reopen form hidden
  const refreshTimer = useRef(null);
  const { hash } = useLocation();
  const [winners, setWinners] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/admin/campaigns/${id}`);
      setData(res.data);
    } catch (err) {
      setError(getError(err));
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // Winners list (public data, names already partly hidden) once the draw is completed.
  const campaignStatus = data?.campaign?.status;
  useEffect(() => {
    if (campaignStatus !== 'completed') {
      setWinners(null);
      return undefined;
    }
    let cancelled = false;
    api
      .get(`/campaigns/${id}`)
      .then((res) => !cancelled && setWinners(res.data.winners || []))
      .catch(() => !cancelled && setWinners([]));
    return () => {
      cancelled = true;
    };
  }, [id, campaignStatus]);

  // Coming from Admin > Draws > "Winners list": jump to the winners section.
  useEffect(() => {
    if (hash === '#winners' && winners) {
      document.getElementById('winners')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [hash, winners]);

  // Live refresh when tickets are bought or the status changes.
  useEffect(() => {
    const socket = getSocket();
    const subscribe = () => socket.emit('subscribe_campaign', id);
    const refresh = (p) => {
      if (p.campaignId !== id) return;
      clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(load, 400);
    };
    subscribe();
    socket.on('connect', subscribe);
    socket.on('tickets_update', refresh);
    socket.on('campaign_status', refresh);
    return () => {
      clearTimeout(refreshTimer.current);
      socket.emit('unsubscribe_campaign', id);
      socket.off('connect', subscribe);
      socket.off('tickets_update', refresh);
      socket.off('campaign_status', refresh);
    };
  }, [id, load]);

  async function act(path, confirmMessage) {
    if (confirmMessage && !window.confirm(confirmMessage)) return;
    setBusy(path);
    setError('');
    try {
      await api.post(`/admin/campaigns/${id}/${path}`);
    } catch (err) {
      setError(getError(err));
    } finally {
      await load();
      setBusy('');
    }
  }

  function showReopenForm(currentEnd) {
    let end = new Date(currentEnd);
    if (end <= new Date()) end = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    // datetime-local needs local time without a timezone suffix
    setReopenAt(new Date(end.getTime() - end.getTimezoneOffset() * 60000).toISOString().slice(0, 16));
  }

  async function reopenSales(event) {
    event.preventDefault();
    const end = new Date(reopenAt);
    if (Number.isNaN(end.getTime()) || end <= new Date()) {
      setError('Choose a new end time in the future.');
      return;
    }
    setBusy('reopen-sales');
    setError('');
    try {
      await api.post(`/admin/campaigns/${id}/reopen-sales`, { endsAt: end.toISOString() });
      setReopenAt(null);
    } catch (err) {
      setError(getError(err));
    } finally {
      await load();
      setBusy('');
    }
  }

  async function remove() {
    if (!window.confirm('Delete this draft campaign permanently?')) return;
    try {
      await api.delete(`/admin/campaigns/${id}`);
      navigate('/admin');
    } catch (err) {
      setError(getError(err));
    }
  }

  if (!data) {
    return error ? (
      <ErrorBox message={error} />
    ) : (
      <Spinner label="Loading campaign..." />
    );
  }

  const { campaign: c, financials: f } = data;
  const locked = Boolean(c.fairness.publicEntropy);
  const publicLink = `${window.location.origin}/campaigns/${c.id}`;
  const soldAtClose = c.fairness.ticketsAtClose ?? c.ticketsSold;
  const shortOfPrizes = soldAtClose < c.totalWinners;
  const startMessage = shortOfPrizes
    ? `Only ${soldAtClose} tickets were sold for ${c.totalWinners} prizes. The best ${soldAtClose} prizes will be awarded and ${c.totalWinners - soldAtClose} will not be awarded. Start the live draw now?`
    : 'Start the live draw now? Ticket holders will watch it in real time.';

  return (
    <div className="space-y-8">
      <div>
        <Link to="/admin" className="text-sm text-slate-400 hover:text-white">
          ← Dashboard
        </Link>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-black">{c.title}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-400">
              <StatusBadge status={c.status} />
              <span>Draw time: {dateTime(c.endsAt)}</span>
              {c.status !== 'draft' && (
                <a href={publicLink} target="_blank" rel="noreferrer" className="text-brand-300 underline">
                  Public page ↗
                </a>
              )}
            </div>
          </div>

          {/* ---------------- lifecycle actions ---------------- */}
          <div className="flex flex-wrap gap-2">
            {(c.status === 'draft' || c.status === 'active') && (
              <Link to={`/admin/campaigns/${c.id}/edit`} className="btn-ghost">
                Edit
              </Link>
            )}
            {c.status === 'draft' && (
              <>
                <button className="btn-gold" disabled={!!busy} onClick={() => act('publish', 'Publish and open ticket sales? Prices and prizes will be locked.')}>
                  {busy === 'publish' ? 'Publishing...' : 'Publish'}
                </button>
                <button className="btn-danger" onClick={remove}>
                  Delete
                </button>
              </>
            )}
            {c.status === 'active' && (
              <button className="btn-primary" disabled={!!busy} onClick={() => act('close-sales', 'Close ticket sales now and lock the draw inputs?')}>
                {busy === 'close-sales' ? 'Closing...' : 'Close sales now'}
              </button>
            )}
            {c.status === 'sales_closed' && !locked && (
              <button className="btn-primary" disabled={!!busy} onClick={() => act('close-sales')}>
                {busy === 'close-sales' ? 'Fetching entropy...' : 'Lock draw inputs (retry)'}
              </button>
            )}
            {c.status === 'sales_closed' && locked && (
              <button className="btn-gold px-6" disabled={!!busy || soldAtClose === 0} onClick={() => act('start-draw', startMessage)}>
                <Icon name="radio" size={16} />
                {busy === 'start-draw' ? 'Starting...' : 'Start live draw'}
              </button>
            )}
            {c.status === 'sales_closed' && (
              <button className="btn-ghost" disabled={!!busy} onClick={() => showReopenForm(c.endsAt)}>
                Reopen sales
              </button>
            )}
            {(c.status === 'active' || (c.status === 'sales_closed' && !locked)) && (
              <button className="btn-danger" disabled={!!busy} onClick={() => act('cancel', 'Cancel this campaign and refund all tickets?')}>
                Cancel &amp; refund
              </button>
            )}
            {c.status === 'completed' && (
              <button className="btn-ghost" onClick={() => setShowVerify(true)}>
                Verify result
              </button>
            )}
          </div>
        </div>
      </div>

      <ErrorBox message={error} />

      {c.status === 'sales_closed' && reopenAt !== null && (
        <form onSubmit={reopenSales} className="card flex flex-wrap items-end gap-3 p-6">
          <div>
            <label className="label" htmlFor="reopen-end">
              New end time for ticket sales
            </label>
            <input
              id="reopen-end"
              type="datetime-local"
              className="input"
              value={reopenAt}
              onChange={(e) => setReopenAt(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn-gold" disabled={!!busy}>
            {busy === 'reopen-sales' ? 'Reopening...' : 'Confirm reopen'}
          </button>
          <button type="button" className="btn-ghost" disabled={!!busy} onClick={() => setReopenAt(null)}>
            Keep closed
          </button>
          <p className="w-full text-xs text-slate-400">
            Buyers can purchase tickets again. When you close sales next time, new draw inputs are locked.
          </p>
        </form>
      )}

      {c.status === 'sales_closed' && locked && shortOfPrizes && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
          {soldAtClose === 0
            ? 'No tickets have been sold. Reopen sales before starting the draw.'
            : `${soldAtClose} tickets sold for ${c.totalWinners} prizes. You can start the draw now (the best ${soldAtClose} prizes are awarded) or reopen sales to sell more.`}
        </div>
      )}

      {c.status === 'live' && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          <Icon name="radio" size={16} className="mr-1.5 inline" />
          The draw is live right now. Ticket holders are watching in the live room
          {c.draw ? (
            <>
              {' '}
              (<code>/draw/live/{c.draw.id}</code>)
            </>
          ) : null}
          . This page updates automatically when it finishes.
        </div>
      )}

      {c.status === 'sales_closed' && !locked && (
        <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
          Sales are closed but the public entropy could not be fetched yet. Use “Lock draw inputs (retry)”. The
          scheduler also retries automatically.
        </div>
      )}

      {/* ---------------- winners list (print / save image / share) ---------------- */}
      {c.status === 'completed' && (
        <section id="winners" className="card scroll-mt-28 space-y-4 p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <Icon name="crown" size={20} className="text-amber-300" />
                Winners list
              </h2>
              <p className="text-xs text-slate-500">Save it as an image to post on social media, or print it.</p>
            </div>
            {winners && winners.length > 0 && <WinnersShare campaign={c} winners={winners} />}
          </div>

          {!winners && <Spinner label="Loading winners..." />}
          {winners && winners.length === 0 && <p className="text-sm text-slate-500">No winners were recorded for this draw.</p>}
          {winners && winners.length > 0 && (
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
          )}
        </section>
      )}

      {/* ---------------- financial analytics ---------------- */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold">Financial analytics</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Tickets sold" value={num(f.ticketsSold)} hint={`${percent(f.sellThrough)} of ${num(f.maxTickets)}`} />
          <StatCard label="Total revenue" value={money(f.revenue)} tone="gold" hint={`${num(f.ticketsSold)} × ${money(f.ticketPrice)}`} />
          <StatCard label="Total investment" value={money(f.investment)} hint="prizes at cost" />
          <StatCard
            label="Net profit"
            value={money(f.netProfit)}
            tone={f.netProfit >= 0 ? 'good' : 'bad'}
            hint={`margin ${percent(f.profitMargin)}`}
          />
        </div>

        <div className="card space-y-3 p-6">
          <ProgressBar value={f.ticketsSold} max={f.maxTickets} />
          <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-400">
            <span>
              Break-even at <b className="text-slate-200">{f.breakEvenTickets == null ? '-' : num(f.breakEvenTickets)}</b>{' '}
              tickets
              {f.breakEvenTickets != null && (
                <b className={f.ticketsSold >= f.breakEvenTickets ? ' text-emerald-300' : ' text-amber-300'}>
                  {f.ticketsSold >= f.breakEvenTickets ? ' (reached)' : ` (${num(f.breakEvenTickets - f.ticketsSold)} to go)`}
                </b>
              )}
            </span>
            <span>
              Unique buyers: <b className="text-slate-200">{num(f.uniqueBuyers)}</b>
            </span>
            <span>
              Profit if sold out: <b className="text-slate-200">{money(f.maxPotentialProfit)}</b>
            </span>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
          <div className="card space-y-3 p-6">
            <h3 className="font-bold">Tickets sold per day</h3>
            <SalesChart days={f.salesByDay} />
          </div>
          <div className="card space-y-3 p-6">
            <h3 className="font-bold">Top buyers</h3>
            {f.topBuyers.length === 0 && <p className="text-sm text-slate-500">No buyers yet.</p>}
            <ul className="space-y-2 text-sm">
              {f.topBuyers.map((b) => (
                <li key={b.email} className="flex items-center justify-between gap-2">
                  <span className="truncate text-slate-200">{b.name}</span>
                  <span className="tabular-nums text-slate-400">
                    {b.tickets} · {money(b.spent)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* ---------------- prizes ---------------- */}
      <section className="card overflow-hidden">
        <div className="border-b border-slate-800 px-6 py-4">
          <h2 className="text-lg font-bold">Prize tiers &amp; investment</h2>
        </div>
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-950/40 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-6 py-3">Tier</th>
              <th className="px-3 py-3">Prize</th>
              <th className="px-3 py-3 text-right">Qty</th>
              <th className="px-3 py-3 text-right">Cost each</th>
              <th className="px-6 py-3 text-right">Total cost</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {c.prizes.map((p) => (
              <tr key={p.id}>
                <td className="px-6 py-3 font-bold text-amber-300">#{p.tier}</td>
                <td className="px-3 py-3">{p.name}</td>
                <td className="px-3 py-3 text-right tabular-nums">{p.quantity}</td>
                <td className="px-3 py-3 text-right tabular-nums">{money(p.costPerUnit)}</td>
                <td className="px-6 py-3 text-right font-semibold tabular-nums">{money(p.totalCost)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-slate-700 bg-slate-950/40">
              <td colSpan={4} className="px-6 py-3 text-right text-xs uppercase text-slate-400">
                Total investment
              </td>
              <td className="px-6 py-3 text-right text-lg font-black tabular-nums">{money(c.totalInvestment)}</td>
            </tr>
          </tfoot>
        </table>
      </section>

      <FairnessPanel campaign={c} onVerify={() => setShowVerify(true)} />

      {showVerify && <VerifyModal campaignId={c.id} onClose={() => setShowVerify(false)} />}
    </div>
  );
}
