import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { getError } from '../api/client.js';
import CampaignCard from '../components/CampaignCard.jsx';
import Spinner, { ErrorBox } from '../components/Spinner.jsx';

const TABS = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'On sale' },
  { id: 'live', label: 'Live' },
  { id: 'completed', label: 'Completed' },
];

export default function Home() {
  const [campaigns, setCampaigns] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('all');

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
    if (tab === 'all') return campaigns;
    if (tab === 'live') return campaigns.filter((c) => c.status === 'live' || c.status === 'sales_closed');
    return campaigns.filter((c) => c.status === tab);
  }, [campaigns, tab]);

  return (
    <div className="container-page py-10">
      <section className="mb-10 overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-brand-800/50 via-slate-900 to-amber-500/10 p-8 sm:p-12">
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-amber-300">Provably fair lucky draws</p>
        <h1 className="max-w-2xl text-4xl font-black leading-tight sm:text-5xl">
          Win big. <span className="text-amber-300">Verify</span> every draw yourself.
        </h1>
        <p className="mt-4 max-w-xl text-slate-300">
          Every draw is locked with a cryptographic commitment before tickets go on sale. After the draw, the secret is
          revealed so anyone can prove the winners were never rigged.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a href="#draws" className="btn-gold">
            Browse draws
          </a>
          <Link to="/register" className="btn-ghost">
            Create account
          </Link>
        </div>
      </section>

      <div id="draws" className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-extrabold">Lucky draws</h2>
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

      <ErrorBox message={error} />
      {!campaigns && !error && <Spinner label="Loading draws..." />}

      {campaigns && visible.length === 0 && (
        <div className="card p-10 text-center text-slate-400">No draws here yet. Check back soon!</div>
      )}

      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((c) => (
          <CampaignCard key={c.id} campaign={c} />
        ))}
      </div>
    </div>
  );
}
