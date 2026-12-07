import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { getError } from '../api/client.js';
import { useSettings } from '../context/SettingsContext.jsx';
import Spinner, { ErrorBox, SuccessBox } from '../components/Spinner.jsx';
import Icon from '../components/Icon.jsx';
import { AccountChooser, SendDetails, StepTitle } from '../components/SendMoney.jsx';
import { BANKS } from '../lib/banks.js';
import { ORDER_STATUS_META, dateTime, moneyIn } from '../lib/format.js';

function CopyButton({ value }) {
  const [copied, setCopied] = useState(false);
  if (!value) return null;
  return (
    <button
      type="button"
      className="rounded-md border border-slate-700 px-2 py-0.5 text-[11px] font-semibold text-slate-300 hover:border-amber-400 hover:text-amber-300"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          /* clipboard blocked: the value is still visible to copy by hand */
        }
      }}
    >
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}

function Row({ label, value, copy = false, mono = false }) {
  if (!value) return null;
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <span className="text-xs uppercase tracking-wide text-slate-500">{label}</span>
      <span className="flex items-center gap-2 text-right">
        <span className={`font-semibold text-slate-100 ${mono ? 'font-mono' : ''}`}>{value}</span>
        {copy && <CopyButton value={value} />}
      </span>
    </div>
  );
}

function PaymentPopup({ title, message, idLabel, idValue, onClose }) {
  return (
    <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="card w-full max-w-md animate-modalIn space-y-4 p-6 text-center">
        <Icon name="check" size={48} className="mx-auto text-emerald-300" />
        <h2 className="text-xl font-extrabold text-white">{title}</h2>
        <p className="text-sm text-slate-300">{message}</p>
        <div className="rounded-xl border border-white/10 px-4">
          <Row label={idLabel} value={idValue} copy mono />
        </div>
        <button type="button" className="btn-gold w-full" onClick={onClose} autoFocus>
          OK
        </button>
      </div>
    </div>
  );
}

export default function OrderPage() {
  const { orderId } = useParams();
  const { settings } = useSettings();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ txnId: '', senderBank: '', senderName: '', senderAccount: '', note: '' });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [popup, setPopup] = useState(null); // 'submitted' | 'approved' | null
  const prefilledFor = useRef(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/orders/${orderId}`);
      setData(res.data);
      setError('');
    } catch (err) {
      setError(getError(err));
    }
  }, [orderId]);

  useEffect(() => {
    load();
  }, [load]);

  // Fill in what we already know, once per order, so the buyer types as little as possible.
  useEffect(() => {
    const o = data?.order;
    if (!o || prefilledFor.current === o.orderId) return;
    prefilledFor.current = o.orderId;
    setForm({
      txnId: o.proof?.txnId || '',
      senderBank: o.proof?.senderBank || '',
      senderName: o.proof?.senderName || o.contact?.name || '',
      senderAccount: o.proof?.senderAccount || o.contact?.accountNumber || '',
      note: o.proof?.note || '',
    });
  }, [data]);

  // While we wait for the admin, quietly check for an approval.
  const status = data?.order?.status;
  useEffect(() => {
    if (status !== 'pending' && status !== 'submitted') return undefined;
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [status, load]);

  // Show the success popup once per order, when the payment has been verified.
  const successId = data?.order?.successTxnId;
  useEffect(() => {
    if (status !== 'approved' || !successId) return;
    try {
      if (localStorage.getItem(`paid-popup-${successId}`)) return;
    } catch {
      /* storage blocked: just show the popup */
    }
    setPopup('approved');
  }, [status, successId]);

  function closePopup() {
    if (popup === 'approved') {
      try {
        localStorage.setItem(`paid-popup-${successId}`, '1');
      } catch {
        /* storage blocked */
      }
    }
    setPopup(null);
  }

  if (error && !data) {
    return (
      <div className="container-page py-10">
        <ErrorBox message={error} />
        <Link to="/my-tickets" className="btn-ghost mt-4">
          ← My tickets
        </Link>
      </div>
    );
  }
  if (!data) return <Spinner label="Loading your order..." />;

  const { order, tickets } = data;

  async function testPay(result) {
    setBusy(true);
    setFormError('');
    try {
      await api.post(`/orders/${orderId}/test-pay`, { result });
      if (result === 'failed') setFormError('Test payment failed. No ticket was issued. You can try again.');
      await load();
    } catch (err) {
      setFormError(getError(err));
    } finally {
      setBusy(false);
    }
  }
  const meta = ORDER_STATUS_META[order.status] || { label: order.status, className: 'bg-slate-700 text-slate-200' };
  const m = order.method;
  const amount = moneyIn(order.currency.amount, order.currency.code);
  const open = order.status === 'pending' || order.status === 'submitted';

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submitProof(e) {
    e.preventDefault();
    setBusy(true);
    setFormError('');
    if (!form.senderBank) {
      setFormError('Please choose the app or bank you paid from');
      setBusy(false);
      return;
    }
    try {
      await api.post(`/orders/${orderId}/proof`, form);
      await load();
      setPopup('submitted');
    } catch (err) {
      setFormError(getError(err));
    } finally {
      setBusy(false);
    }
  }

  async function chooseAccount(methodId) {
    setBusy(true);
    setFormError('');
    try {
      await api.post(`/orders/${orderId}/method`, { methodId });
      await load();
    } catch (err) {
      setFormError(getError(err));
    } finally {
      setBusy(false);
    }
  }

  async function cancelOrder() {
    if (!window.confirm('Cancel this order? If you already sent money, please contact us first.')) return;
    try {
      await api.post(`/orders/${orderId}/cancel`);
      await load();
    } catch (err) {
      setError(getError(err));
    }
  }

  return (
    <div className="container-page max-w-3xl py-10">
      <Link to="/my-tickets" className="mb-4 inline-block text-sm text-slate-400 hover:text-white">
        ← My tickets & orders
      </Link>

      {popup === 'submitted' && (
        <PaymentPopup
          title="Payment details submitted"
          message={`We received the details of your ${amount} payment to our ${m.label} account. It is now waiting for verification.`}
          idLabel="Transaction ID"
          idValue={order.successTxnId}
          onClose={closePopup}
        />
      )}
      {popup === 'approved' && (
        <PaymentPopup
          title={order.isTest ? 'Test payment successful' : 'Payment successful'}
          message={
            order.isTest
              ? `Test only: no real money was moved. Your tickets for ${amount} have been issued.`
              : `Your ${amount} payment to our ${m.label} account has been verified.`
          }
          idLabel="Transaction ID"
          idValue={order.successTxnId}
          onClose={closePopup}
        />
      )}

      <div className="card space-y-6 p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="label">Order</div>
            <h1 className="font-mono text-2xl font-black text-white">{order.orderId}</h1>
            <Link to={`/campaigns/${order.campaign.id}`} className="text-sm text-amber-300 hover:underline">
              {order.campaign.title}
            </Link>
          </div>
          <span className={`chip text-sm ${meta.className}`}>{meta.label}</span>
        </div>

        <div className="grid gap-3 rounded-xl bg-slate-950/60 p-4 text-sm sm:grid-cols-3">
          <div>
            <div className="label">Tickets</div>
            <div className="text-lg font-bold">{order.quantity}</div>
          </div>
          <div>
            <div className="label">Amount to pay</div>
            <div className="text-lg font-extrabold text-amber-300">{amount}</div>
            {order.currency.code !== order.baseCurrency && (
              <div className="text-xs text-slate-500">≈ {moneyIn(order.baseAmount, order.baseCurrency)}</div>
            )}
          </div>
          <div>
            <div className="label">Placed</div>
            <div className="font-semibold">{dateTime(order.createdAt)}</div>
          </div>
        </div>

        {order.status === 'pending' && data.testGateway && (
          <section className="space-y-3 rounded-xl border-2 border-dashed border-amber-400/60 bg-amber-400/10 p-4">
            <h2 className="flex items-center gap-2 text-lg font-bold text-amber-200">
              <Icon name="alert" size={20} />
              Test payment gateway
            </h2>
            <p className="text-sm text-amber-100">
              For demonstration only. Do not send any money. These buttons imitate a gateway reply.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-gold" disabled={busy} onClick={() => testPay('success')}>
                <Icon name="check" size={16} />
                Test successful payment
              </button>
              <button type="button" className="btn-ghost" disabled={busy} onClick={() => testPay('failed')}>
                <Icon name="x" size={16} />
                Test failed payment
              </button>
            </div>
            <ErrorBox message={formError} />
          </section>
        )}

        {order.status === 'pending' && !data.testGateway && (
          <>
            <AccountChooser methods={settings.payments.methods} current={m} disabled={busy} onChoose={chooseAccount} />
            <SendDetails
              method={m}
              amount={amount}
              rawAmount={order.currency.amount}
              reference={order.orderId}
              instructions={settings.payments.instructions}
            />
          </>
        )}

        {open && !(data.testGateway && order.status === 'pending') && (
          <section className="space-y-3">
            {order.status === 'pending' ? (
              <>
                <StepTitle n={3}>Confirm your payment</StepTitle>
                <p className="text-sm text-slate-300">After sending the money, fill in these details from your payment receipt.</p>
              </>
            ) : (
              <h2 className="text-lg font-bold">Your payment details</h2>
            )}

            {order.status === 'submitted' && order.proof && (
              <div className="space-y-2">
                <SuccessBox message="Payment details received. We are verifying your payment, this page updates automatically." />
                <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 px-4">
                  <Row label="Transaction ID" value={order.successTxnId} copy mono />
                  <Row label="Your bank TID" value={order.proof.txnId} mono />
                  <Row label="Your bank / wallet" value={order.proof.senderBank} />
                  <Row label="Sender name" value={order.proof.senderName} />
                  <Row label="Sender account" value={order.proof.senderAccount} />
                  <Row label="Submitted" value={dateTime(order.proof.submittedAt)} />
                </div>
                <p className="text-xs text-slate-500">Made a mistake? Submit the form again to correct your details.</p>
              </div>
            )}

            <form onSubmit={submitProof} className="space-y-4">
              <div>
                <label className="label" htmlFor="sbank">I paid from *</label>
                <select id="sbank" className="input" required value={form.senderBank} onChange={set('senderBank')}>
                  <option value="">Choose your app or bank</option>
                  {BANKS.map((bank) => (
                    <option key={bank} value={bank} className="bg-slate-900">
                      {bank}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="txn">Transaction ID (TID) *</label>
                <input id="txn" className="input text-lg" required minLength={4} autoComplete="off" value={form.txnId} onChange={set('txnId')} placeholder="e.g. 3012345678" />
                <p className="mt-1 text-xs text-slate-500">You will find it on the receipt or SMS you got after paying.</p>
              </div>
              <div>
                <label className="label" htmlFor="sname">Sender name *</label>
                <input id="sname" className="input" required minLength={2} value={form.senderName} onChange={set('senderName')} />
              </div>
              <div>
                <label className="label" htmlFor="sacc">Sender account / mobile number</label>
                <input id="sacc" className="input" value={form.senderAccount} onChange={set('senderAccount')} placeholder="optional" />
              </div>
              <details>
                <summary className="cursor-pointer text-sm text-slate-400 hover:text-white">Add a note (optional)</summary>
                <input id="note" aria-label="Note" className="input mt-2" value={form.note} onChange={set('note')} />
              </details>
              <ErrorBox message={formError} />
              <button className="btn-gold w-full py-3 text-base" disabled={busy}>
                {busy ? 'Please wait...' : order.status === 'pending' ? 'Submit payment' : 'Update my details'}
              </button>
              <button type="button" className="btn-ghost w-full" onClick={cancelOrder}>
                Cancel order
              </button>
            </form>
          </section>
        )}

        {order.status === 'approved' && (
          <section className="space-y-4">
            <SuccessBox
              message={
                order.isTest
                  ? 'TEST payment (no real money). Your test tickets have been issued.'
                  : 'Payment verified. Your tickets are confirmed. Good luck!'
              }
            />
            <Row label="Transaction ID" value={order.successTxnId} copy mono />
            <div className="flex flex-wrap gap-1.5">
              {tickets.map((t) => (
                <span key={t.id} className="chip animate-pop bg-brand-500/20 font-mono text-brand-100">
                  {t.code}
                </span>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to={`/receipt/${order.orderId}`} className="btn-gold">
                <Icon name="receipt" size={16} />
                View / print payment slip
              </Link>
              <Link to="/my-tickets" className="btn-ghost">
                My tickets
              </Link>
            </div>
          </section>
        )}

        {order.status === 'rejected' && (
          <section className="space-y-3">
            <ErrorBox message={`Payment could not be verified. Reason: ${order.rejectionReason || 'not specified'}`} />
            <p className="text-sm text-slate-400">
              If you believe this is a mistake, please{' '}
              <Link to="/contact" className="text-amber-300 underline">
                contact us
              </Link>{' '}
              with your order reference.
            </p>
            <Link to={`/campaigns/${order.campaign.id}`} className="btn-ghost">
              Place a new order
            </Link>
          </section>
        )}

        {order.status === 'cancelled' && <p className="text-sm text-slate-400">This order was cancelled.</p>}
      </div>
    </div>
  );
}
