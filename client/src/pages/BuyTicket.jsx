import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { getError } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import Spinner, { ErrorBox } from '../components/Spinner.jsx';
import CurrencySelect from '../components/CurrencySelect.jsx';
import PaymentMethodPicker from '../components/PaymentMethodPicker.jsx';
import { money } from '../lib/format.js';

function Notice({ children, back, extra }) {
  return (
    <div className="container-page max-w-xl py-10">
      <div className="card space-y-4 p-6 text-center">
        <div className="text-slate-300">{children}</div>
        <div className="flex flex-wrap justify-center gap-2">
          <Link to={back} className="btn-ghost">
            ← Back to draw
          </Link>
          {extra}
        </div>
      </div>
    </div>
  );
}

/**
 * Buy Ticket page: your details, how many tickets, and how you want to pay.
 * Submitting creates the order and opens the page that shows where to send the money.
 * (In demo mode it issues the tickets instantly instead, with no payment.)
 */
export default function BuyTicket() {
  const { campaignId } = useParams();
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();
  const { settings, currency, refresh } = useSettings();

  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [settingsReady, setSettingsReady] = useState(false);
  const [form, setForm] = useState({
    name: user?.name || '',
    accountNumber: '',
    whatsapp: user?.whatsapp || '',
    quantity: 1,
    method: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [adminBlocked, setAdminBlocked] = useState(false);

  useEffect(() => {
    api
      .get(`/campaigns/${campaignId}`)
      .then((res) => setData(res.data))
      .catch((err) => setLoadError(getError(err)));
  }, [campaignId]);

  // Pre-fill the WhatsApp number the customer used last time.
  useEffect(() => {
    let cancelled = false;
    api
      .get('/auth/me')
      .then((res) => {
        const saved = res.data.user?.whatsapp;
        if (!cancelled && saved) setForm((f) => (f.whatsapp ? f : { ...f, whatsapp: saved }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Always use fresh payment settings (the account list only comes down once you are logged in).
  useEffect(() => {
    let cancelled = false;
    Promise.resolve(refresh()).finally(() => !cancelled && setSettingsReady(true));
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  if (loadError) {
    return (
      <div className="container-page max-w-xl py-10">
        <ErrorBox message={loadError} />
        <Link to="/draws" className="btn-ghost mt-4">
          ← All draws
        </Link>
      </div>
    );
  }
  if (!data || !settingsReady) return <Spinner label="Loading..." />;

  const { campaign, myTicketCount } = data;
  const back = `/campaigns/${campaign.id}`;
  const demo = settings.payments.demoMode;
  const methods = settings.payments.methods;
  const maxQty = Math.max(0, Math.min(campaign.ticketsRemaining, campaign.maxTicketsPerUser - myTicketCount));

  if (campaign.status !== 'active') return <Notice back={back}>Ticket sales for this draw are closed.</Notice>;
  if (campaign.ticketsRemaining <= 0) return <Notice back={back}>All tickets are sold.</Notice>;
  if (maxQty <= 0) {
    return <Notice back={back}>You have reached the limit of {campaign.maxTicketsPerUser} tickets per person.</Notice>;
  }
  if (!demo && methods.length === 0) {
    return (
      <Notice
        back={back}
        extra={
          isAdmin ? (
            <Link to="/admin/payment-methods" className="btn-gold">
              Add payment account
            </Link>
          ) : (
            <Link to="/contact" className="btn-primary">
              Contact us
            </Link>
          )
        }
      >
        {isAdmin ? (
          <>
            <b className="text-white">No payment method is enabled yet.</b>
            <br />
            Add your Bank, Easypaisa or JazzCash account under Admin → Payment accounts. After that this form will work.
          </>
        ) : (
          'Payments are not available right now. Please contact us to buy tickets.'
        )}
      </Notice>
    );
  }

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const clamp = (n) => Math.min(maxQty, Math.max(1, Number.isFinite(n) ? n : 1));
  const setQty = (n) => setForm((f) => ({ ...f, quantity: clamp(n) }));

  async function submit(e) {
    e.preventDefault();
    setError('');
    // Admins can't buy tickets: show a pop up and don't send anything to the server.
    if (isAdmin) {
      setAdminBlocked(true);
      return;
    }
    if (!demo && !form.method) {
      setError('Please choose how you want to pay.');
      return;
    }
    setBusy(true);
    try {
      if (demo) {
        await api.post(`/campaigns/${campaign.id}/tickets`, { quantity: form.quantity, whatsapp: form.whatsapp });
        navigate('/my-tickets');
        return;
      }
      const { data: res } = await api.post('/orders', {
        campaignId: campaign.id,
        quantity: form.quantity,
        name: form.name,
        accountNumber: form.accountNumber,
        whatsapp: form.whatsapp,
        methodId: form.method,
        currency,
      });
      navigate(`/orders/${res.order.orderId}`);
    } catch (err) {
      if (err?.response?.status === 403 && /admin/i.test(getError(err))) setAdminBlocked(true);
      else setError(getError(err));
      setBusy(false);
    }
  }

  return (
    <div className="container-page max-w-xl py-8">
      {adminBlocked && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setAdminBlocked(false)}
        >
          <div className="card w-full max-w-sm space-y-4 p-6 text-center" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-black text-white">Admin can't buy a ticket</h2>
            <p className="text-sm text-slate-300">
              Admin accounts can't buy tickets. Please use a regular user account to take part in a draw.
            </p>
            <button type="button" className="btn-gold w-full" autoFocus onClick={() => setAdminBlocked(false)}>
              OK
            </button>
          </div>
        </div>
      )}

      <Link to={back} className="mb-4 inline-block text-sm text-slate-400 hover:text-white">
        ← Back to draw
      </Link>

      <form onSubmit={submit} className="card space-y-6 p-6 sm:p-8">
        <div>
          <h1 className="text-2xl font-black">Buy Ticket</h1>
          <p className="text-sm text-slate-400">{campaign.title}</p>
        </div>

        <section className="space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wide text-amber-300">1. Your details</h2>
          <div>
            <label className="label" htmlFor="b-name">
              Full name
            </label>
            <input id="b-name" className="input" required minLength={2} maxLength={100} value={form.name} onChange={set('name')} />
          </div>
          <div>
            <label className="label" htmlFor="b-account">
              Account number
            </label>
            <input
              id="b-account"
              className="input"
              type="text"
              autoComplete="off"
              required
              minLength={7}
              maxLength={40}
              pattern="[A-Za-z0-9 \-]{7,40}"
              title="7 or more letters or digits. Spaces and dashes are allowed."
              placeholder="Your wallet number, bank account or IBAN"
              value={form.accountNumber}
              onChange={set('accountNumber')}
            />
          </div>
          <div>
            <label className="label" htmlFor="b-wa">
              WhatsApp number
            </label>
            <input
              id="b-wa"
              className="input"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              minLength={10}
              maxLength={20}
              pattern="[+0-9 \-]{10,20}"
              title="Your WhatsApp number with the country code, for example +92 300 1234567"
              placeholder="+92 300 1234567"
              value={form.whatsapp}
              onChange={set('whatsapp')}
            />
            <p className="mt-1.5 text-xs text-slate-500">
              We send your payment confirmation and ticket numbers to this WhatsApp number. Include the country code.
            </p>
          </div>
          <div>
            <label className="label" htmlFor="b-qty">
              Number of tickets
            </label>
            <div className="flex items-center gap-2">
              <button type="button" className="btn-ghost h-11 w-11" onClick={() => setQty(form.quantity - 1)}>
                −
              </button>
              <input
                id="b-qty"
                type="number"
                min={1}
                max={maxQty}
                required
                value={form.quantity}
                onChange={(e) => setQty(parseInt(e.target.value, 10))}
                className="input h-11 text-center text-lg font-bold"
              />
              <button type="button" className="btn-ghost h-11 w-11" onClick={() => setQty(form.quantity + 1)}>
                +
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">You can buy up to {maxQty} more tickets in this draw.</p>
          </div>
        </section>

        {demo ? (
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
            Demo mode is ON: tickets are issued instantly and no real payment is taken. Turn demo mode off in Admin →
            Settings to accept Bank, Easypaisa and JazzCash payments.
          </p>
        ) : (
          <section className="space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wide text-amber-300">2. Choose how to pay</h2>
            <PaymentMethodPicker
              methods={methods}
              value={form.method}
              onChange={(id) => setForm((f) => ({ ...f, method: id }))}
            />
          </section>
        )}

        <div className="rounded-xl bg-slate-950/60 px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-slate-400">Total to pay</span>
            <span className="flex items-center gap-2">
              <span className="text-xl font-extrabold text-amber-300">{money(form.quantity * campaign.ticketPrice)}</span>
              <CurrencySelect />
            </span>
          </div>
        </div>

        <ErrorBox message={error} />

        <button className="btn-gold w-full py-3 text-base" disabled={busy}>
          {busy ? 'Please wait...' : demo ? 'Get my tickets (demo)' : 'Continue to payment'}
        </button>
        {!demo && (
          <p className="text-center text-xs text-slate-500">
            Next you will see the account to send your money to. Your tickets are issued once we verify the payment.
          </p>
        )}
      </form>
    </div>
  );
}
