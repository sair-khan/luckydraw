import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { getError } from '../api/client.js';
import Spinner, { ErrorBox, SuccessBox } from '../components/Spinner.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import TicketSlip from '../components/TicketSlip.jsx';
import { ORDER_STATUS_META, dateTime, moneyIn } from '../lib/format.js';
import Icon from '../components/Icon.jsx';

function OrdersSection({ orders }) {
  if (orders.length === 0) return null;
  return (
    <section className="card mb-8 overflow-hidden">
      <div className="border-b border-slate-800 px-6 py-4">
        <h2 className="text-lg font-bold">My orders & payments</h2>
        <p className="text-xs text-slate-500">Tickets appear below once your payment is verified.</p>
      </div>
      {/* Phones: one card per order. Tablets and up: the table below. */}
      <ul className="divide-y divide-slate-800 md:hidden">
        {orders.map((o) => {
          const meta = ORDER_STATUS_META[o.status] || { label: o.status, className: 'bg-slate-700 text-slate-200' };
          return (
            <li key={o.id} className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-mono text-xs font-semibold text-white">{o.orderId}</div>
                  <div className="truncate text-sm text-slate-300">{o.campaign.title}</div>
                  <div className="text-xs text-slate-500">{dateTime(o.createdAt)}</div>
                </div>
                <span className={`chip shrink-0 ${meta.className}`}>{meta.label}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-400">
                  {o.quantity} ticket{o.quantity === 1 ? '' : 's'}
                </span>
                <span className="font-semibold tabular-nums text-amber-200">
                  {moneyIn(o.currency.amount, o.currency.code)}
                </span>
              </div>
              <div className="flex gap-2">
                {o.status === 'approved' && (
                  <Link to={`/receipt/${o.orderId}`} className="btn-gold flex-1 py-2">
                    <Icon name="receipt" size={16} />
                    Slip
                  </Link>
                )}
                <Link to={`/orders/${o.orderId}`} className="btn-ghost flex-1 py-2">
                  {o.status === 'pending' ? 'Pay now' : 'View'}
                </Link>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-slate-950/40 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-6 py-3">Order</th>
              <th className="px-3 py-3">Draw</th>
              <th className="px-3 py-3 text-right">Qty</th>
              <th className="px-3 py-3 text-right">Amount</th>
              <th className="px-3 py-3">Status</th>
              <th className="px-6 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {orders.map((o) => {
              const meta = ORDER_STATUS_META[o.status] || { label: o.status, className: 'bg-slate-700 text-slate-200' };
              return (
                <tr key={o.id} className="hover:bg-slate-800/30">
                  <td className="px-6 py-3">
                    <div className="font-mono text-xs font-semibold text-white">{o.orderId}</div>
                    <div className="text-xs text-slate-500">{dateTime(o.createdAt)}</div>
                  </td>
                  <td className="px-3 py-3 text-slate-300">{o.campaign.title}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{o.quantity}</td>
                  <td className="px-3 py-3 text-right font-semibold tabular-nums text-amber-200">
                    {moneyIn(o.currency.amount, o.currency.code)}
                  </td>
                  <td className="px-3 py-3">
                    <span className={`chip ${meta.className}`}>{meta.label}</span>
                  </td>
                  <td className="px-6 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      {o.status === 'approved' && (
                        <Link to={`/receipt/${o.orderId}`} className="btn-gold px-3 py-1.5">
                          <Icon name="receipt" size={16} />
                          Slip
                        </Link>
                      )}
                      <Link to={`/orders/${o.orderId}`} className="btn-ghost px-3 py-1.5">
                        {o.status === 'pending' ? 'Pay now' : 'View'}
                      </Link>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function MyTickets() {
  const [groups, setGroups] = useState(null);
  const [orders, setOrders] = useState([]);
  const [error, setError] = useState('');

  const [notice, setNotice] = useState('');
  const knownTickets = useRef(null);

  // Load now, then check again every 10 seconds so newly issued tickets appear without a refresh.
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      Promise.all([api.get('/tickets/mine'), api.get('/orders/mine')])
        .then(([t, o]) => {
          if (cancelled) return;
          const ids = t.data.groups.flatMap((g) => g.tickets.map((ticket) => ticket.id));
          if (knownTickets.current) {
            const added = ids.filter((id) => !knownTickets.current.has(id)).length;
            if (added > 0) setNotice(`New tickets added: ${added}`);
          }
          knownTickets.current = new Set(ids);
          setGroups(t.data.groups);
          setOrders(o.data.orders);
          setError('');
        })
        .catch((err) => {
          // A failed background check keeps the tickets already on screen.
          if (!cancelled && !knownTickets.current) setError(getError(err));
        });
    load();
    const timer = setInterval(load, 10000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  if (error) return <div className="container-page py-10"><ErrorBox message={error} /></div>;
  if (!groups) return <Spinner label="Loading your tickets..." />;

  return (
    <div className="container-page py-10">
      <div className="mb-8">
        <h1 className="text-3xl font-black">My tickets</h1>
        <p className="mt-1 text-sm text-slate-400">Your orders, verified tickets and live draw rooms in one place.</p>
      </div>

      {notice && (
        <div className="mb-6">
          <SuccessBox message={notice} />
        </div>
      )}

      <OrdersSection orders={orders} />

      {groups.length === 0 && (
        <div className="card p-10 text-center">
          <Icon name="ticket" size={48} className="mx-auto text-brand-200" />
          <p className="mt-3 text-slate-300">
            {orders.length > 0
              ? 'No confirmed tickets yet. They appear here as soon as your payment is verified.'
              : 'You have not bought any tickets yet.'}
          </p>
          <Link to="/draws" className="btn-primary mt-5">
            Browse draws
          </Link>
        </div>
      )}

      <div className="space-y-5">
        {groups.map((g) => (
          <section key={g.campaign.id} className="card space-y-4 p-5 sm:p-6">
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
              <div className="flex flex-wrap gap-2">
                <TicketSlip group={g} />
                {g.campaign.drawId && (
                  <Link to={`/draw/live/${g.campaign.drawId}`} className="btn-gold">
                    <Icon name={g.campaign.status === 'live' ? 'radio' : 'eye'} size={16} />
                    {g.campaign.status === 'live' ? 'Join live draw' : 'Open draw room'}
                  </Link>
                )}
              </div>
            </div>

            {g.wins > 0 && (
              <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm font-semibold text-amber-200">
                <Icon name="trophy" size={16} className="mr-1.5 inline" />
                Congratulations! {g.wins} of your tickets won a prize.
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {g.tickets.map((t) => (
                <span
                  key={t.id}
                  title={`Order ${t.orderId}`}
                  className={`chip font-mono ${
                    t.isWinner
                      ? 'bg-gradient-to-r from-amber-300 to-amber-400 text-slate-900 shadow-glowGold'
                      : t.paymentStatus === 'refunded'
                        ? 'bg-slate-800 text-slate-500 line-through'
                        : 'bg-brand-500/15 text-brand-100 ring-1 ring-inset ring-brand-400/30'
                  }`}
                >
                  {t.code}
                  {t.isWinner && (
                    <>
                      <Icon name="trophy" size={12} className="ml-1" />
                      <span className="sr-only">Winning ticket</span>
                    </>
                  )}
                </span>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
