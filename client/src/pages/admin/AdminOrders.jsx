import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { getError } from '../../api/client.js';
import Pager from '../../components/Pager.jsx';
import Spinner, { ErrorBox, SuccessBox } from '../../components/Spinner.jsx';
import Icon from '../../components/Icon.jsx';
import { METHOD_ICON_NAME, ORDER_STATUS_META, dateTime, moneyBase, moneyIn } from '../../lib/format.js';

const TABS = [
  { id: 'submitted', label: 'To verify' },
  { id: 'pending', label: 'Awaiting payment' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: '', label: 'All' },
];

function Field({ label, children }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className="text-sm font-semibold text-slate-100">{children || '-'}</div>
    </div>
  );
}

function OrderCard({ order, onChanged, setFlash }) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const meta = ORDER_STATUS_META[order.status] || { label: order.status, className: 'bg-slate-700 text-slate-200' };
  const open = order.status === 'pending' || order.status === 'submitted';

  async function approve() {
    // Safety check: look in your bank / wallet first, then type the amount that really arrived.
    const typed = window.prompt(
      `Approve ${order.orderId}?\n\nOpen your ${order.method?.label || 'bank / wallet'} and find the payment ` +
        `(buyer's transaction ID: ${order.proof?.txnId || 'none given'}).\n\n` +
        `Type the exact amount you RECEIVED in ${order.currency.code}. ${order.quantity} ticket(s) will be issued immediately.`
    );
    if (typed === null) return;
    setBusy(true);
    try {
      const { data } = await api.post(`/admin/orders/${order.orderId}/approve`, { receivedAmount: typed });
      setFlash({ ok: `Approved ${order.orderId}: ${data.tickets.length} ticket(s) issued, receipt ${data.order.receiptNo}.` });
      onChanged();
    } catch (err) {
      setFlash({ error: getError(err) });
    } finally {
      setBusy(false);
    }
  }

  async function resendWhatsapp() {
    setBusy(true);
    try {
      const { data } = await api.post(`/admin/orders/${order.orderId}/resend-whatsapp`, {});
      if (data.result.status === 'sent') setFlash({ ok: `WhatsApp message sent to ${order.contact?.whatsapp}.` });
      else setFlash({ error: `WhatsApp message not sent: ${data.result.error || data.result.status}` });
      onChanged();
    } catch (err) {
      setFlash({ error: getError(err) });
    } finally {
      setBusy(false);
    }
  }

  async function reject() {
    setBusy(true);
    try {
      await api.post(`/admin/orders/${order.orderId}/reject`, { reason });
      setFlash({ ok: `Rejected ${order.orderId}.` });
      setRejecting(false);
      setReason('');
      onChanged();
    } catch (err) {
      setFlash({ error: getError(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card space-y-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="font-mono text-sm font-bold text-white">{order.orderId}</div>
          {order.isTest && <span className="chip bg-amber-400 text-slate-900">TEST - no real money</span>}
          <div className="text-xs text-slate-500">Placed {dateTime(order.createdAt)}</div>
          {order.successTxnId && <div className="font-mono text-xs text-slate-400">{order.successTxnId}</div>}
        </div>
        <span className={`chip ${meta.className}`}>{meta.label}</span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Buyer">
          {order.contact?.name || order.buyer?.name}
          <div className="text-xs font-normal text-slate-400">{order.buyer?.email}</div>
          {order.contact?.accountNumber && (
            <div className="break-all text-xs font-normal text-slate-400">A/C {order.contact.accountNumber}</div>
          )}
          {order.contact?.phone && <div className="text-xs font-normal text-slate-400">Phone: {order.contact.phone}</div>}
          {order.contact?.whatsapp && (
            <div className="text-xs font-normal text-slate-400">
              WhatsApp:{' '}
              <a
                href={`https://wa.me/${order.contact.whatsapp.replace(/\D/g, '')}`}
                target="_blank"
                rel="noreferrer"
                className="text-emerald-300 underline"
              >
                {order.contact.whatsapp}
              </a>
            </div>
          )}
        </Field>
        <Field label="Draw">
          <Link to={`/admin/campaigns/${order.campaign.id}`} className="hover:text-amber-300">
            {order.campaign.title}
          </Link>
          <div className="text-xs font-normal text-slate-400">{order.quantity} ticket(s)</div>
        </Field>
        <Field label="Amount to receive">
          <span className="text-amber-300">{moneyIn(order.currency.amount, order.currency.code)}</span>
          {order.currency.code !== order.baseCurrency && (
            <div className="text-xs font-normal text-slate-400">≈ {moneyBase(order.baseAmount)} base</div>
          )}
        </Field>
        <Field label="Method">
          <Icon name={METHOD_ICON_NAME[order.method?.type] || 'wallet'} size={16} className="mr-1.5 inline" />
          {order.method?.label}
          <div className="text-xs font-normal text-slate-400">{order.method?.accountNumber || order.method?.iban}</div>
        </Field>
      </div>

      {order.proof ? (
        <div className="grid gap-4 rounded-xl border border-sky-500/20 bg-sky-500/5 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Transaction ID">
            <span className="font-mono">{order.proof.txnId}</span>
          </Field>
          <Field label="Sender bank / wallet">{order.proof.senderBank}</Field>
          <Field label="Sender name">{order.proof.senderName}</Field>
          <Field label="Sender account">{order.proof.senderAccount}</Field>
          <Field label="Submitted">{dateTime(order.proof.submittedAt)}</Field>
          {order.proof.note && (
            <div className="sm:col-span-2 lg:col-span-4">
              <Field label="Buyer note">{order.proof.note}</Field>
            </div>
          )}
        </div>
      ) : (
        open && <p className="text-sm text-slate-500">The buyer has not submitted payment details yet.</p>
      )}

      {order.status === 'approved' && (
        <p className="text-sm text-emerald-300">
          Approved {dateTime(order.approvedAt)} · receipt {order.receiptNo} · tickets #{order.ticketRange?.first}–#
          {order.ticketRange?.last}{' '}
          <Link to={`/receipt/${order.orderId}`} className="ml-2 font-semibold underline hover:text-emerald-200">
            <Icon name="receipt" size={16} className="mr-1 inline" />
            View / print slip
          </Link>
        </p>
      )}
      {order.status === 'approved' && order.contact?.whatsapp && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {order.whatsappNotice?.status === 'sent' && (
            <span className="text-emerald-300">WhatsApp confirmation sent {dateTime(order.whatsappNotice.at)}</span>
          )}
          {order.whatsappNotice?.status === 'failed' && (
            <span className="text-rose-300">WhatsApp failed: {order.whatsappNotice.error}</span>
          )}
          {order.whatsappNotice?.status === 'skipped' && (
            <span className="text-amber-300">WhatsApp not sent: {order.whatsappNotice.error}</span>
          )}
          {!order.whatsappNotice && <span className="text-slate-400">WhatsApp confirmation: no result yet</span>}
          <button className="btn-ghost px-3 py-1.5" onClick={resendWhatsapp} disabled={busy}>
            {order.whatsappNotice?.status === 'sent' ? 'Send again' : 'Send now'}
          </button>
        </div>
      )}
      {order.status === 'rejected' && <p className="text-sm text-rose-300">Rejected: {order.rejectionReason}</p>}

      {open && !rejecting && (
        <div className="flex flex-wrap gap-2">
          <button className="btn-gold" onClick={approve} disabled={busy}>
            <Icon name="check" size={16} />
            {busy ? 'Working...' : 'Approve & issue tickets'}
          </button>
          <button className="btn-ghost" onClick={() => setRejecting(true)} disabled={busy}>
            Reject
          </button>
        </div>
      )}

      {open && rejecting && (
        <div className="space-y-2">
          <label className="label" htmlFor={`reason-${order.id}`}>
            Reason shown to the buyer
          </label>
          <input
            id={`reason-${order.id}`}
            className="input"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Transaction ID not found in our account"
            autoFocus
          />
          <div className="flex gap-2">
            <button className="btn-danger" onClick={reject} disabled={busy || reason.trim().length < 3}>
              Confirm rejection
            </button>
            <button className="btn-ghost" onClick={() => setRejecting(false)}>
              Back
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminOrders() {
  const [status, setStatus] = useState('submitted');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState({});

  const load = useCallback(async () => {
    try {
      const res = await api.get('/admin/orders', { params: { status: status || undefined, q: q || undefined, page } });
      setData(res.data);
      setError('');
    } catch (err) {
      setError(getError(err));
    }
  }, [status, q, page]);

  useEffect(() => {
    const t = setTimeout(load, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  // New payments appear by themselves, without refreshing the page.
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) load();
    }, 15000);
    return () => clearInterval(timer);
  }, [load]);

  const changed = () => {
    load();
    window.dispatchEvent(new Event('admin-counts-changed'));
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-black">Payments</h1>
        <p className="text-sm text-slate-400">
          Check the money arrived in your bank / Easypaisa / JazzCash account, then approve to issue the tickets.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-xl border border-slate-800 bg-slate-900/60 p-1">
          {TABS.map((t) => (
            <button
              key={t.id || 'all'}
              onClick={() => {
                setStatus(t.id);
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                status === t.id ? 'bg-brand-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.label}
              {data && t.id !== undefined && (
                <span className="ml-1.5 text-xs opacity-70">{t.id ? data.counts[t.id] : data.counts.all}</span>
              )}
            </button>
          ))}
        </div>
        <input
          className="input w-full sm:w-64"
          placeholder="Search order, TID, name, email..."
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
      </div>

      <ErrorBox message={error || flash.error} />
      <SuccessBox message={flash.ok} />

      {!data && !error && <Spinner label="Loading payments..." />}
      {data && data.orders.length === 0 && (
        <div className="card p-10 text-center text-slate-400">Nothing here. You are all caught up.</div>
      )}

      <div className="space-y-4">
        {data?.orders.map((o) => (
          <OrderCard key={o.id} order={o} onChanged={changed} setFlash={setFlash} />
        ))}
      </div>

      {data && <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
    </div>
  );
}
