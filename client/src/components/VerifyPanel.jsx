import { useCallback, useEffect, useState } from 'react';
import api, { getError } from '../api/client.js';
import { verifyDrawInBrowser, sha256Hex } from '../lib/verify.js';
import Spinner, { ErrorBox } from './Spinner.jsx';
import { entropyLink } from './FairnessPanel.jsx';
import Icon from './Icon.jsx';

/**
 * Independent verification tool. All cryptography runs in the player's browser (Web Crypto);
 * the server only supplies the public data.
 */
export default function VerifyPanel({ campaignId, initialData }) {
  const [data, setData] = useState(initialData || null);
  const [loadError, setLoadError] = useState('');
  const [seedInput, setSeedInput] = useState(initialData?.serverSeed || '');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [runError, setRunError] = useState('');
  const [liveHash, setLiveHash] = useState('');

  useEffect(() => {
    if (initialData) return undefined;
    let cancelled = false;
    api
      .get(`/campaigns/${campaignId}/verification`)
      .then((res) => {
        if (cancelled) return;
        setData(res.data.verification);
        setSeedInput(res.data.verification.serverSeed || '');
      })
      .catch((err) => !cancelled && setLoadError(getError(err)));
    return () => {
      cancelled = true;
    };
  }, [campaignId, initialData]);

  const run = useCallback(
    async (override) => {
      if (!data) return;
      setRunning(true);
      setRunError('');
      try {
        setResult(await verifyDrawInBrowser(data, { serverSeed: override ?? seedInput }));
      } catch (err) {
        // Show the problem instead of failing silently.
        setResult(null);
        setRunError(`Verification could not run: ${err?.message || err}`);
      } finally {
        setRunning(false);
      }
    },
    [data, seedInput]
  );

  // Show the hash of whatever is typed in the seed box, live.
  useEffect(() => {
    let cancelled = false;
    if (!seedInput.trim()) {
      setLiveHash('');
      return undefined;
    }
    sha256Hex(seedInput.trim())
      .then((h) => !cancelled && setLiveHash(h))
      .catch(() => !cancelled && setLiveHash(''));
    return () => {
      cancelled = true;
    };
  }, [seedInput]);

  // Auto-run once when the seed is already public.
  useEffect(() => {
    if (data?.seedRevealed && data.serverSeed) run(data.serverSeed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  if (loadError) return <ErrorBox message={loadError} />;
  if (!data) return <Spinner label="Loading verification data..." />;

  const link = entropyLink(data.publicEntropy);
  const hashMatches = liveHash && liveHash === String(data.serverHash).toLowerCase();

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <div className="label">Published server hash (before the draw)</div>
        <code className="h-mono block rounded-lg bg-slate-950/70 p-3">{data.serverHash}</code>
      </div>

      <div className="space-y-1">
        <label className="label" htmlFor="seed">
          Server seed {data.seedRevealed ? '(revealed)' : '(not revealed yet)'}
        </label>
        <input
          id="seed"
          className="input font-mono text-xs"
          value={seedInput}
          onChange={(e) => {
            setSeedInput(e.target.value);
            setResult(null);
          }}
          placeholder={data.seedRevealed ? '' : 'Available after the draw completes'}
          disabled={!data.seedRevealed}
          spellCheck={false}
        />
        {liveHash && (
          <p className={`text-xs ${hashMatches ? 'text-emerald-300' : 'text-rose-300'}`}>
            SHA-256 of this seed: <span className="break-all font-mono">{liveHash}</span>{' '}
            {hashMatches ? '✓ matches' : '✗ does not match the published hash'}
          </p>
        )}
        {data.seedRevealed && (
          <p className="text-[11px] text-slate-500">
            Tip: change one character in the seed to see that tampering is detected.
          </p>
        )}
      </div>

      <div className="grid gap-3 rounded-xl bg-slate-950/50 p-4 text-xs text-slate-400 sm:grid-cols-2">
        <div>
          Tickets at close: <b className="text-slate-100">{data.totalTickets ?? '-'}</b>
        </div>
        <div>
          Algorithm: <b className="text-slate-100">{data.algorithmVersion}</b>
        </div>
        <div className="sm:col-span-2">
          Public entropy{data.publicEntropy ? ` (${data.publicEntropy.source}, ${data.publicEntropy.reference})` : ''}:
          <code className="h-mono mt-1 block">{data.publicEntropy?.value || 'not locked yet'}</code>
          {link && (
            <a href={link} target="_blank" rel="noreferrer" className="mt-1 inline-block text-brand-300 underline">
              Open public source ↗
            </a>
          )}
        </div>
      </div>

      <button
        className="btn-primary w-full"
        onClick={() => run()}
        disabled={running || !data.seedRevealed || !seedInput.trim()}
      >
        {running ? 'Verifying in your browser...' : 'Run verification'}
      </button>

      <ErrorBox message={runError} />

      {!data.seedRevealed && (
        <p className="text-sm text-amber-200/80">
          The seed is revealed automatically once the draw completes. Until then you can only confirm the commitment
          above is published.
        </p>
      )}

      {result && (
        <div className="space-y-3">
          <ul className="space-y-2">
            {result.checks.map((c) => (
              <li
                key={c.id}
                className={`flex gap-3 rounded-xl border p-3 text-sm ${
                  c.ok
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-100'
                }`}
              >
                <span className="font-bold">{c.ok ? '✓' : '✗'}</span>
                <div className="min-w-0">
                  <div>{c.label}</div>
                  <div className="break-all text-[11px] opacity-70">{c.detail}</div>
                </div>
              </li>
            ))}
          </ul>
          {result.error && <ErrorBox message={result.error} />}
          {result.allOk && (
            <div className="rounded-xl border border-emerald-400/40 bg-emerald-400/10 p-4 text-center font-semibold text-emerald-200">
              <Icon name="shield" size={18} className="mr-2 inline" />
              Draw verified. The results were not manipulated.
            </div>
          )}
          {result.complete && result.recomputed?.length > 0 && (
            <details className="rounded-xl border border-slate-800 p-3 text-sm">
              <summary className="cursor-pointer font-semibold text-slate-200">
                Winning tickets recomputed in your browser
              </summary>
              <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                {result.recomputed.map((w) => (
                  <li key={`${w.prizeTier}-${w.position}`} className="flex justify-between rounded bg-slate-950/60 px-3 py-1.5">
                    <span className="truncate text-slate-300">
                      {w.prizeName} #{w.position}
                    </span>
                    <span className="font-mono font-bold text-amber-300">{w.ticketNumber}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
