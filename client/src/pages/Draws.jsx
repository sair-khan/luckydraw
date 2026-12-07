import { useEffect, useMemo, useState } from 'react';
import api, { getError } from '../api/client.js';
import CampaignCard from '../components/CampaignCard.jsx';
import Spinner, { ErrorBox } from '../components/Spinner.jsx';

const TABS = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'On sale' },
  { id: 'live', label: 'Live' },
  { id: 'completed', label: 'Completed' },
];

export default function Draws() {
  const [campaigns, setCampaigns] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      api
        .get('/campaigns')
        .then((res) => !cancelled && setCampaigns(res.data.campaigns))
        .catch((err) => !cancelled && setError(getError(err)));
    load();
    const timer = setInterval(load, 20000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const visible = useMemo(() => {
    if (!campaigns) return [];
    let list = campaigns;
    if (tab === 'live') list = list.filter((c) => c.status === 'live' || c.status === 'sales_closed');
    else if (tab !== 'all') list = list.filter((c) => c.status === tab);
    const q = search.trim().toLowerCase();
    if (q) list = list.filter((c) => c.title.toLowerCase().includes(q));
    return list;
  }, [campaigns, tab, search]);

  return (
    <div className="container-page py-10">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black">Lucky draws</h1>
          <p className="text-sm text-slate-400">Pick a draw, buy tickets and watch the live show.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <input
            className="input w-56"
            placeholder="Search draws..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search draws"
          />
          <div className="flex gap-1 rounded-xl border border-slate-800 bg-slate-900/60 p-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                  tab === t.id ? 'bg-brand-600 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <ErrorBox message={error} />
      {!campaigns && !error && <Spinner label="Loading draws..." />}

      {campaigns && visible.length === 0 && (
        <div className="card p-10 text-center text-slate-400">No draws match. Check back soon!</div>
      )}

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((c) => (
          <CampaignCard key={c.id} campaign={c} />
        ))}
      </div>
    </div>
  );
}
