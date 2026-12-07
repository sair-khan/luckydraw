import { useState } from 'react';
import { dateTime } from '../lib/format.js';
import Icon from './Icon.jsx';

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="rounded-md border border-slate-700 px-2 py-0.5 text-[11px] text-slate-300 hover:border-slate-500"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          /* clipboard unavailable */
        }
      }}
    >
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}

function Step({ n, title, done, children }) {
  return (
    <li className="flex gap-3">
      <div
        className={`mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full text-xs font-bold ${
          done ? 'bg-emerald-500 text-slate-900' : 'bg-slate-800 text-slate-400'
        }`}
      >
        {done ? '✓' : n}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="text-sm font-semibold text-white">{title}</div>
        {children}
      </div>
    </li>
  );
}

export function entropyLink(entropy) {
  if (!entropy) return null;
  if (entropy.source?.startsWith('drand')) {
    const round = entropy.reference?.replace('round ', '');
    return round ? `https://api.drand.sh/v2/beacons/quicknet/rounds/${round}` : null;
  }
  if (entropy.source?.startsWith('bitcoin')) {
    return `https://blockstream.info/block/${entropy.value}`;
  }
  return null;
}

/** Shows the three stages of the provably fair protocol for a campaign. */
export default function FairnessPanel({ campaign, onVerify }) {
  const f = campaign.fairness;
  const locked = Boolean(f.publicEntropy);
  const link = entropyLink(f.publicEntropy);

  return (
    <section className="card space-y-5 p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Icon name="lock" size={20} />
            Provably fair
          </h2>
          <p className="text-sm text-slate-400">
            The winner is decided by maths, not by the admin. You can check it yourself.
          </p>
        </div>
        <button className="btn-ghost shrink-0" onClick={onVerify}>
          Verify draw
        </button>
      </div>

      {f.reopenCount > 0 && (
        <p className="rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
          Ticket sales were reopened after the draw inputs had been locked ({f.reopenCount}{' '}
          {f.reopenCount === 1 ? 'time' : 'times'}).
        </p>
      )}

      <ol className="space-y-4">
        <Step n={1} title="Committed before any ticket was sold" done>
          <p className="text-xs text-slate-400">
            Published fingerprint (SHA-256) of the secret server seed. It cannot be changed afterwards.
          </p>
          <div className="flex items-start gap-2 rounded-lg bg-slate-950/70 p-2.5">
            <code className="h-mono flex-1">{f.serverHash}</code>
            <CopyButton text={f.serverHash} />
          </div>
        </Step>

        <Step n={2} title="Draw inputs locked when sales close" done={locked}>
          {locked ? (
            <div className="space-y-1 text-xs text-slate-400">
              <p>
                Tickets sold at close: <b className="text-slate-200">{f.ticketsAtClose}</b>
              </p>
              <p>
                Public entropy ({f.publicEntropy.source}, {f.publicEntropy.reference}):
              </p>
              <code className="h-mono block rounded-lg bg-slate-950/70 p-2.5">{f.publicEntropy.value}</code>
              {link && (
                <a href={link} target="_blank" rel="noreferrer" className="text-brand-300 underline">
                  Check this value on the public source ↗
                </a>
              )}
              <p className="text-slate-500">Locked {dateTime(f.publicEntropy.fetchedAt)}</p>
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              When sales end, the ticket count and an external random value (drand / Bitcoin) are frozen here.
            </p>
          )}
        </Step>

        <Step n={3} title="Seed revealed after the draw" done={f.seedRevealed}>
          {f.seedRevealed ? (
            <p className="text-xs text-emerald-300">
              The secret seed is public. Anyone can recompute the winners - click “Verify draw”.
            </p>
          ) : (
            <p className="text-xs text-slate-500">
              After the draw finishes, the raw server seed is published so you can confirm it matches the hash above.
            </p>
          )}
        </Step>
      </ol>
    </section>
  );
}
