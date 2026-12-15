import { useEffect, useMemo, useState } from 'react';
import api, { getError } from '../api/client.js';
import CampaignCard from '../components/CampaignCard.jsx';
import { ErrorBox } from '../components/Spinner.jsx';
import { CardGridSkeleton } from '../components/Skeleton.jsx';
import Reveal from '../components/Reveal.jsx';
import Icon from '../components/Icon.jsx';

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
          <div className="relative">
            <Icon name="search" size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              className="input w-full pl-10 sm:w-64"
              placeholder="Search draws..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search draws"
            />
          </div>
          <div className="flex gap-1 rounded-xl border border-slate-800 bg-slate-900/60 p-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${
                  tab === t.id ? 'bg-aurora-gradient text-white shadow-glow' : 'text-slate-400 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <ErrorBox message={error} />
      {!campaigns && !error && <CardGridSkeleton count={6} />}

      {campaigns && visible.length === 0 && (
        <div className="card p-10 text-center text-slate-400">
          <Icon name="search" size={32} className="mx-auto mb-3 text-brand-300" />
          No draws match. Check back soon!
        </div>
      )}

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((c, i) => (
          <Reveal key={c.id} delay={Math.min(i, 5) * 60} className="h-full">
            <CampaignCard campaign={c} />
          </Reveal>
        ))}
      </div>
    </div>
  );
}
