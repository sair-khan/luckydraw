import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import api, { getError } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ErrorBox, SuccessBox } from './Spinner.jsx';
import { money } from '../lib/format.js';

/** Simulated checkout: reserves ticket numbers atomically on the server. */
export default function TicketPurchase({ campaign, ownedCount, onPurchased }) {
  const { user } = useAuth();
  const location = useLocation();
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState(null);

  const allowance = Math.max(0, campaign.maxTicketsPerUser - ownedCount);
  const maxQty = Math.min(campaign.ticketsRemaining, allowance);

  if (!user) {
    return (
      <div className="space-y-3 text-sm text-slate-300">
        <p>Create a free account or log in to buy tickets.</p>
        <Link to="/login" state={{ from: location.pathname }} className="btn-primary w-full">
          Log in to participate
        </Link>
      </div>
    );
  }

  if (maxQty <= 0) {
    return (
      <p className="text-sm text-slate-300">
        {campaign.ticketsRemaining <= 0
          ? 'All tickets are sold. Good luck to everyone!'
          : `You have reached the limit of ${campaign.maxTicketsPerUser} tickets per person.`}
      </p>
    );
  }

  const clamp = (n) => Math.min(maxQty, Math.max(1, Number.isFinite(n) ? n : 1));

  async function pay() {
    setBusy(true);
    setError('');
    setReceipt(null);
    try {
      // Simulated payment gateway latency
      await new Promise((resolve) => setTimeout(resolve, 900));
      const { data } = await api.post(`/campaigns/${campaign.id}/tickets`, { quantity });
      setReceipt(data);
      setQuantity(1);
      onPurchased?.(data);
    } catch (err) {
      setError(getError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <label className="label" htmlFor="qty">
          Number of tickets
        </label>
        <div className="flex items-center gap-2">
          <button type="button" className="btn-ghost h-11 w-11" onClick={() => setQuantity((q) => clamp(q - 1))}>
            −
          </button>
          <input
            id="qty"
            type="number"
            min={1}
            max={maxQty}
            value={quantity}
            onChange={(e) => setQuantity(clamp(parseInt(e.target.value, 10)))}
            className="input h-11 text-center text-lg font-bold"
          />
          <button type="button" className="btn-ghost h-11 w-11" onClick={() => setQuantity((q) => clamp(q + 1))}>
            +
          </button>
        </div>
        <p className="mt-1.5 text-xs text-slate-500">
          You can buy up to {maxQty} more ({ownedCount} owned, limit {campaign.maxTicketsPerUser}).
        </p>
      </div>

      <div className="flex items-center justify-between rounded-xl bg-slate-950/60 px-4 py-3">
        <span className="text-sm text-slate-400">Total</span>
        <span className="text-xl font-extrabold text-amber-300">{money(quantity * campaign.ticketPrice)}</span>
      </div>

      <ErrorBox message={error} />

      <button className="btn-gold w-full py-3 text-base" onClick={pay} disabled={busy}>
        {busy ? 'Processing payment...' : `Pay ${money(quantity * campaign.ticketPrice)} (simulated)`}
      </button>
      <p className="text-center text-[11px] text-slate-500">
        Demo checkout: no real payment is taken. Each ticket gets a unique number.
      </p>

      {receipt && (
        <div className="space-y-2">
          <SuccessBox message={`Order ${receipt.order.orderId} confirmed - ${receipt.order.quantity} ticket(s).`} />
          <div className="flex flex-wrap gap-1.5">
            {receipt.tickets.map((t) => (
              <span key={t.id} className="chip animate-pop bg-brand-500/20 text-brand-100">
                {t.code}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
