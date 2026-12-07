import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { getError } from '../api/client.js';
import { useSettings } from '../context/SettingsContext.jsx';
import Spinner, { ErrorBox } from '../components/Spinner.jsx';
import { dateTime, moneyIn } from '../lib/format.js';
import Icon from '../components/Icon.jsx';

function Line({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-200 py-2 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="text-right font-semibold text-slate-900">{children}</span>
    </div>
  );
}

/** Printable payment slip. "Print / Save as PDF" uses the browser's print dialog. */
export default function Receipt() {
  const { orderId } = useParams();
  const { settings } = useSettings();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get(`/orders/${orderId}`)
      .then((res) => setData(res.data))
      .catch((err) => setError(getError(err)));
  }, [orderId]);

  if (error) {
    return (
      <div className="container-page py-10">
        <ErrorBox message={error} />
      </div>
    );
  }
  if (!data) return <Spinner label="Preparing your slip..." />;

  const { order, tickets } = data;

  if (order.status !== 'approved') {
    return (
      <div className="container-page max-w-xl py-16 text-center">
        <Icon name="receipt" size={48} className="mx-auto text-brand-200" />
        <h1 className="mt-3 text-2xl font-extrabold">Slip not available yet</h1>
        <p className="mt-2 text-slate-400">
          A payment slip is generated once your payment has been verified and approved.
        </p>
        <Link to={`/orders/${order.orderId}`} className="btn-primary mt-6">
          Back to my order
        </Link>
      </div>
    );
  }

  const cur = order.currency.code;
  const unitPaid = order.unitPrice * order.currency.rate;
  const contact = settings.contact;

  return (
    <div className="container-page max-w-2xl py-8">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link to={`/orders/${order.orderId}`} className="text-sm text-slate-400 hover:text-white">
          ← Back to order
        </Link>
        <button className="btn-gold" onClick={() => window.print()}>
          <Icon name="printer" size={16} />
          Print / Save as PDF
        </button>
      </div>

      <article className="print-area relative overflow-hidden rounded-2xl bg-white p-8 text-slate-900 shadow-soft">
        <div className="pointer-events-none absolute right-6 top-6 rotate-12 rounded-lg border-4 border-emerald-600 px-4 py-1 text-2xl font-black uppercase tracking-widest text-emerald-600 opacity-80">
          {order.isTest ? 'Test' : 'Paid'}
        </div>

        <div className="flex items-center gap-3 border-b-2 border-slate-900 pb-4">
          <img src="/markhor-logo.svg" alt="" className="h-12 w-12 rounded-lg" />
          <div>
            <div className="text-xl font-black uppercase tracking-wider">Markhor LuckDraw</div>
            <div className="text-xs uppercase tracking-[0.25em] text-slate-500">Payment receipt</div>
          </div>
        </div>

        <div className="mt-4 grid gap-x-8 sm:grid-cols-2">
          <Line label="Receipt no.">
            <span className="font-mono">{order.receiptNo}</span>
          </Line>
          <Line label="Date">{dateTime(order.approvedAt)}</Line>
          <Line label="Order reference">
            <span className="font-mono">{order.orderId}</span>
          </Line>
          <Line label="Status">{order.isTest ? 'TEST payment - no real money' : 'Payment verified'}</Line>
        </div>

        <h2 className="mb-1 mt-6 text-xs font-bold uppercase tracking-widest text-slate-500">Buyer</h2>
        <Line label="Name">{order.contact?.name || order.buyer?.name || '-'}</Line>
        {order.contact?.accountNumber && <Line label="Account number">{order.contact.accountNumber}</Line>}
        {order.contact?.phone && <Line label="Phone">{order.contact.phone}</Line>}
        {order.contact?.whatsapp && <Line label="WhatsApp">{order.contact.whatsapp}</Line>}
        <Line label="Email">{order.buyer?.email || '-'}</Line>

        <h2 className="mb-1 mt-6 text-xs font-bold uppercase tracking-widest text-slate-500">Purchase</h2>
        <Line label="Draw">{order.campaign.title}</Line>
        <Line label="Tickets">{order.quantity}</Line>
        <Line label="Price per ticket">{moneyIn(unitPaid, cur)}</Line>
        <div className="flex items-center justify-between rounded-lg bg-slate-900 px-4 py-3 text-white">
          <span className="text-sm font-semibold uppercase tracking-wide">{order.isTest ? 'Test total' : 'Total paid'}</span>
          <span className="text-xl font-black">{moneyIn(order.currency.amount, cur)}</span>
        </div>
        {cur !== order.baseCurrency && (
          <p className="mt-1 text-right text-xs text-slate-500">
            Equivalent to {moneyIn(order.baseAmount, order.baseCurrency)} (rate 1 {order.baseCurrency} ={' '}
            {order.currency.rate} {cur} at time of order)
          </p>
        )}

        <h2 className="mb-1 mt-6 text-xs font-bold uppercase tracking-widest text-slate-500">Payment</h2>
        <Line label="Method">{order.method?.label}</Line>
        <Line label="Transaction ID">
          <span className="font-mono">{order.proof?.txnId || '-'}</span>
        </Line>
        <Line label="Paid by">{order.proof?.senderName || '-'}</Line>

        <h2 className="mb-2 mt-6 text-xs font-bold uppercase tracking-widest text-slate-500">Your ticket numbers</h2>
        <div className="flex flex-wrap gap-1.5">
          {tickets.map((t) => (
            <span key={t.id} className="rounded-md border border-slate-300 bg-slate-50 px-2 py-1 font-mono text-xs font-bold">
              {t.code}
            </span>
          ))}
        </div>

        <div className="mt-8 border-t border-slate-200 pt-4 text-center text-xs text-slate-500">
          <p>
            Keep this slip as proof of payment. Every draw is provably fair and can be verified on the Verify page.
          </p>
          {(contact.email || contact.phone) && (
            <p className="mt-1">
              Questions? {[contact.email, contact.phone].filter(Boolean).join('  ·  ')}
            </p>
          )}
        </div>
      </article>
    </div>
  );
}
