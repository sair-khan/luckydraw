import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { getError } from '../../api/client.js';
import Spinner, { ErrorBox } from '../../components/Spinner.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { dateTime, num } from '../../lib/format.js';

const DRAW_STATUS = {
  pending: 'bg-slate-700/60 text-slate-300',
  live: 'bg-rose-500/20 text-rose-300',
  completed: 'bg-emerald-500/15 text-emerald-300',
};

export default function AdminDraws() {
  const [draws, setDraws] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      api
        .get('/admin/draws')
        .then((res) => !cancelled && setDraws(res.data.draws))
        .catch((err) => !cancelled && setError(getError(err)));
    load();
    const timer = setInterval(load, 15000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-black">Draws</h1>
        <p className="text-sm text-slate-400">Every draw that has been prepared, run or is running live.</p>
      </div>

      <ErrorBox message={error} />
      {!draws && !error && <Spinner label="Loading draws..." />}

      {draws && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-950/40 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Campaign</th>
                  <th className="px-3 py-3">Draw status</th>
                  <th className="px-3 py-3">Campaign</th>
                  <th className="px-3 py-3 text-right">Tickets</th>
                  <th className="px-3 py-3 text-right">Winners</th>
                  <th className="px-3 py-3">Started</th>
                  <th className="px-3 py-3">Completed</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {draws.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-5 py-10 text-center text-slate-500">
                      No draws yet. A draw is created when a campaign's sales close.
                    </td>
                  </tr>
                )}
                {draws.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-800/30">
                    <td className="px-5 py-3 font-semibold text-white">{d.campaignTitle}</td>
                    <td className="px-3 py-3">
                      <span className={`chip ${DRAW_STATUS[d.status] || 'bg-slate-700 text-slate-200'}`}>{d.status}</span>
                    </td>
                    <td className="px-3 py-3">{d.campaignStatus && <StatusBadge status={d.campaignStatus} />}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{num(d.totalTickets)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{num(d.winnersCount)}</td>
                    <td className="px-3 py-3 text-xs text-slate-400">{dateTime(d.startedAt)}</td>
                    <td className="px-3 py-3 text-xs text-slate-400">{dateTime(d.completedAt)}</td>
                    <td className="px-5 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        {d.campaignId && d.status === 'completed' && (
                          <Link to={`/admin/campaigns/${d.campaignId}#winners`} className="btn-gold px-3 py-1.5">
                            Winners list
                          </Link>
                        )}
                        {d.campaignId && (
                          <Link to={`/admin/campaigns/${d.campaignId}`} className="btn-ghost px-3 py-1.5">
                            Manage
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
