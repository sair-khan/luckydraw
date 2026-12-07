import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client.js';
import CampaignCard from '../components/CampaignCard.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { num } from '../lib/format.js';
import Icon from '../components/Icon.jsx';

const STEPS = [
  { icon: 'lock', title: 'Seed is locked first', text: 'Before any ticket is sold, we publish a SHA-256 fingerprint of a secret seed. We cannot change it later.' },
  { icon: 'ticket', title: 'Buy your tickets', text: 'Pay by bank transfer, Easypaisa or JazzCash. Once verified, you get unique ticket numbers and a payment slip.' },
  { icon: 'radio', title: 'Watch the live draw', text: 'Ticket holders enter a live room where the numbers spin in real time and land on the winners.' },
  { icon: 'shield', title: 'Verify it yourself', text: 'After the draw the secret seed is revealed. Anyone can check it matches the fingerprint and recompute the winners.' },
];

export default function Home() {
  const { user } = useAuth();
  const [campaigns, setCampaigns] = useState(null);

  useEffect(() => {
    api
      .get('/campaigns')
      .then((res) => setCampaigns(res.data.campaigns))
      .catch(() => setCampaigns([]));
  }, []);

  const list = campaigns || [];
  const onSale = list.filter((c) => c.status === 'active');
  const live = list.filter((c) => c.status === 'live');
  const completed = list.filter((c) => c.status === 'completed');
  const ticketsSold = list.reduce((sum, c) => sum + (c.ticketsSold || 0), 0);
  const prizesAwarded = completed.reduce((sum, c) => sum + (c.totalWinners || 0), 0);
  const featured = [...live, ...onSale, ...list.filter((c) => c.status === 'sales_closed')].slice(0, 3);

  return (
    <div className="container-page space-y-14 py-10">
      {/* Hero */}
      <section className="overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-brand-800/50 via-slate-900 to-amber-500/10 p-8 sm:p-12">
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-amber-300">Provably fair lucky draws</p>
        <h1 className="max-w-2xl text-4xl font-black leading-tight sm:text-5xl">
          Win big. <span className="text-amber-300">Verify</span> every draw yourself.
        </h1>
        <p className="mt-4 max-w-xl text-slate-300">
          Every draw is locked with a cryptographic commitment before tickets go on sale. After the draw, the secret is
          revealed so anyone can prove the winners were never rigged.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/draws" className="btn-gold">
            Browse draws
          </Link>
          {!user && (
            <Link to="/register" className="btn-ghost">
              Create account
            </Link>
          )}
          <Link to="/about#how-it-works" className="btn-ghost">
            How it works
          </Link>
        </div>
      </section>

      {/* Stats */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Draws on sale', value: num(onSale.length) },
          { label: 'Live right now', value: num(live.length) },
          { label: 'Tickets sold', value: num(ticketsSold) },
          { label: 'Prizes awarded', value: num(prizesAwarded) },
        ].map((s) => (
          <div key={s.label} className="card p-5 text-center">
            <div className="text-3xl font-black text-amber-300 tabular-nums">{campaigns ? s.value : '–'}</div>
            <div className="mt-1 text-xs uppercase tracking-wide text-slate-400">{s.label}</div>
          </div>
        ))}
      </section>

      {/* Featured draws */}
      <section>
        <div className="mb-5 flex items-end justify-between gap-3">
          <h2 className="text-2xl font-extrabold">Featured draws</h2>
          <Link to="/draws" className="text-sm font-semibold text-amber-300 hover:underline">
            See all draws →
          </Link>
        </div>
        {campaigns && featured.length === 0 && (
          <div className="card p-8 text-center text-slate-400">No draws are open right now. Check back soon!</div>
        )}
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {featured.map((c) => (
            <CampaignCard key={c.id} campaign={c} />
          ))}
        </div>
      </section>

      {/* How it works */}
      <section>
        <h2 className="mb-5 text-2xl font-extrabold">Why you can trust the result</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <div key={s.title} className="card space-y-2 p-5">
              <div className="flex items-center gap-2">
                <span className="icon-tile">
                  <Icon name={s.icon} size={22} />
                </span>
                <span className="text-xs font-bold text-slate-500">STEP {i + 1}</span>
              </div>
              <h3 className="font-bold">{s.title}</h3>
              <p className="text-sm text-slate-400">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="card flex flex-wrap items-center justify-between gap-4 p-8">
        <div>
          <h2 className="text-xl font-extrabold">Don't take our word for it</h2>
          <p className="text-sm text-slate-400">Check any finished draw with our built-in verification tool.</p>
        </div>
        <Link to="/verify" className="btn-gold">
          Verify a draw
        </Link>
      </section>
    </div>
  );
}
