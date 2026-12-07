import { useEffect, useState } from 'react';
import api, { getError } from '../../api/client.js';
import Spinner, { ErrorBox } from '../../components/Spinner.jsx';
import { dateTime, moneyIn } from '../../lib/format.js';

/** Every attempt made through the TEST gateway. Refreshes every 10 seconds. */
export default function AdminPaymentRecords() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      api
        .get('/admin/payment-records')
        .then((res) => {
          if (cancelled) return;
          setData(res.data);
          setError('');
        })
        .catch((err) => !cancelled && setError(getError(err)));
    load();
    const timer = setInterval(load, 10000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-black">Test payments</h1>
        <p className="text-sm text-slate-400">
          Latest 200 attempts through the test gateway. No real money is involved.
          {data && ` The gateway is currently ${data.enabled ? 'ON' : 'OFF'}.`}
        </p>
      </div>

      <ErrorBox message={error} />
      {!data && !error && <Spinner label="Loading records..." />}

      {data && (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-950/40 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3">Date</th>
                <th className="px-3 py-3">Buyer</th>
                <th className="px-3 py-3">Order / reference</th>
                <th className="px-3 py-3">Method</th>
                <th className="px-3 py-3 text-right">Amount</th>
                <th className="px-5 py-3">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {data.records.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                    No test payments yet.
                  </td>
                </tr>
              )}
              {data.records.map((r) => (
                <tr key={r.id}>
                  <td className="px-5 py-3 text-xs text-slate-400">{dateTime(r.createdAt)}</td>
                  <td className="px-3 py-3">
                    <div className="font-semibold text-white">{r.buyer?.name || '-'}</div>
                    <div className="text-xs text-slate-500">{r.buyer?.email}</div>
                  </td>
                  <td className="px-3 py-3 font-mono text-xs">
                    <div>{r.orderId}</div>
                    <div className="text-slate-500">{r.gatewayRef}</div>
                  </td>
                  <td className="px-3 py-3">
                    <div>{r.methodLabel}</div>
                    <div className="text-xs text-slate-500">{r.draw}</div>
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">{moneyIn(r.amount, r.currency)}</td>
                  <td className="px-5 py-3">
                    <span
                      className={`chip ${r.result === 'success' ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}`}
                    >
                      {r.result}
                    </span>
                    <div className="mt-1 text-xs text-slate-500">{r.note || `${r.ticketsIssued} ticket(s) issued`}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
