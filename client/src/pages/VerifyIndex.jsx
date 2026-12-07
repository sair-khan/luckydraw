import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { getError } from '../api/client.js';
import Spinner, { ErrorBox } from '../components/Spinner.jsx';
import { dateTime } from '../lib/format.js';

export default function VerifyIndex() {
  const [campaigns, setCampaigns] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/campaigns')
      .then((res) => setCampaigns(res.data.campaigns.filter((c) => c.fairness?.seedRevealed)))
      .catch((err) => setError(getError(err)));
  }, []);

  return (
    <div className="container-page max-w-4xl space-y-8 py-10">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300">Provably fair</p>
        <h1 className="mt-1 text-4xl font-black">Verify a draw</h1>
        <p className="mt-2 max-w-2xl text-slate-400">
          Pick a finished draw below. Your browser will check that the revealed secret seed matches the hash we published
          before sales began, then recompute every winner from scratch. Nothing here relies on trusting our server.
        </p>
      </div>

      <div className="card grid gap-4 p-6 text-sm sm:grid-cols-3">
        {[
          ['1', 'Commitment', 'SHA-256 of the seed is published before sales open.'],
          ['2', 'Fair inputs', 'Ticket count and public randomness are frozen when sales close.'],
          ['3', 'Reveal', 'The seed is revealed after the draw so anyone can re-check the maths.'],
        ].map(([n, t, d]) => (
          <div key={n} className="flex gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 font-bold">{n}</span>
            <div>
              <div className="font-bold">{t}</div>
              <div className="text-slate-400">{d}</div>
            </div>
          </div>
        ))}
      </div>

      <ErrorBox message={error} />
      {!campaigns && !error && <Spinner label="Loading finished draws..." />}

      {campaigns && campaigns.length === 0 && (
        <div className="card p-10 text-center text-slate-400">
          No draw has finished yet. Once a draw completes, its seed is revealed here for verification.
        </div>
      )}

      <div className="space-y-3">
        {(campaigns || []).map((c) => (
          <Link
            key={c.id}
            to={`/verify/${c.id}`}
            className="card flex flex-wrap items-center justify-between gap-3 p-5 transition hover:border-amber-400/50"
          >
            <div>
              <div className="font-bold">{c.title}</div>
              <div className="text-xs text-slate-500">Seed revealed {dateTime(c.fairness.revealedAt)}</div>
            </div>
            <span className="btn-gold px-4 py-2">Verify →</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
