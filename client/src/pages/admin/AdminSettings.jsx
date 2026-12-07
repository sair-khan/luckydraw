import { useEffect, useState } from 'react';
import api, { getError } from '../../api/client.js';
import { useSettings } from '../../context/SettingsContext.jsx';
import Spinner, { ErrorBox, SuccessBox } from '../../components/Spinner.jsx';
import { Link } from 'react-router-dom';
import { dateTime } from '../../lib/format.js';
import Icon from '../../components/Icon.jsx';

function Section({ title, hint, children }) {
  return (
    <section className="card space-y-4 p-6">
      <div>
        <h2 className="text-lg font-bold">{title}</h2>
        {hint && <p className="text-sm text-slate-400">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function Text({ label, value, onChange, placeholder, type = 'text', className = '' }) {
  return (
    <div className={className}>
      <label className="label">{label}</label>
      <input className="input" type={type} value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </div>
  );
}

export default function AdminSettings() {
  const { refresh } = useSettings();
  const [s, setS] = useState(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .get('/admin/settings')
      .then((res) => setS(res.data))
      .catch((err) => setError(getError(err)));
  }, []);

  if (!s) return error ? <ErrorBox message={error} /> : <Spinner label="Loading settings..." />;

  const setContact = (k) => (v) => setS((p) => ({ ...p, contact: { ...p.contact, [k]: v } }));
  const setPay = (k, v) => setS((p) => ({ ...p, payments: { ...p.payments, [k]: v } }));
  const setCur = (i, k, v) =>
    setS((p) => ({
      ...p,
      currency: { ...p.currency, options: p.currency.options.map((c, idx) => (idx === i ? { ...c, [k]: v } : c)) },
    }));
  const addCur = () =>
    setS((p) => ({
      ...p,
      currency: { ...p.currency, options: [...p.currency.options, { code: '', name: '', symbol: '', rate: 1, enabled: true }] },
    }));
  const removeCur = (i) =>
    setS((p) => ({ ...p, currency: { ...p.currency, options: p.currency.options.filter((_, idx) => idx !== i) } }));

  async function save() {
    setBusy(true);
    setError('');
    setSaved('');
    try {
      const body = {
        ...s,
        // Accounts are managed on the Payment accounts page; only send the general payment settings.
        payments: { demoMode: s.payments.demoMode, instructions: s.payments.instructions },
        currency: {
          ...s.currency,
          options: s.currency.options.map((c) => ({ ...c, code: c.code.toUpperCase(), rate: Number(c.rate) })),
        },
      };
      const { data } = await api.put('/admin/settings', body);
      setS(data);
      setSaved('Settings saved. Changes are live on the website.');
      refresh();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(getError(err));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black">Settings</h1>
          <p className="text-sm text-slate-400">Contact details, payment accounts and currencies.</p>
        </div>
        <button className="btn-gold" onClick={save} disabled={busy}>
          {busy ? 'Saving...' : 'Save all changes'}
        </button>
      </div>

      <ErrorBox message={error} />
      <SuccessBox message={saved} />

      {/* ------------------------------------------------------------ contact */}
      <Section title="Contact information" hint="Shown on the public Contact page.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Text label="Support email" type="email" value={s.contact.email} onChange={setContact('email')} placeholder="support@yourdomain.com" />
          <Text label="Phone" value={s.contact.phone} onChange={setContact('phone')} placeholder="+92 300 1234567" />
          <Text label="WhatsApp number" value={s.contact.whatsapp} onChange={setContact('whatsapp')} placeholder="+92 300 1234567" />
          <Text label="Support hours" value={s.contact.hours} onChange={setContact('hours')} />
          <Text className="sm:col-span-2" label="Address" value={s.contact.address} onChange={setContact('address')} />
          <Text label="Facebook page URL" value={s.contact.facebook} onChange={setContact('facebook')} placeholder="https://facebook.com/..." />
          <Text label="Instagram URL" value={s.contact.instagram} onChange={setContact('instagram')} placeholder="https://instagram.com/..." />
        </div>
      </Section>

      {/* ----------------------------------------------------------- payments */}
      <Section
        title="Payment settings"
        hint="Demo mode and the general note buyers see. Your Bank, Easypaisa and JazzCash accounts are managed on their own page."
      >
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-700 bg-slate-950/50 p-4">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 accent-amber-400"
            checked={s.payments.demoMode}
            onChange={(e) => setPay('demoMode', e.target.checked)}
          />
          <span>
            <span className="font-semibold">Demo mode (instant fake checkout)</span>
            <span className="block text-sm text-slate-400">
              Tickets are issued immediately with no real payment. Use only for demos and testing. Turn this OFF to accept
              real money through the accounts below.
            </span>
          </span>
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-400/5 p-4">
          <div>
            <div className="flex items-center gap-2 font-bold">
              <Icon name="bank" size={18} />
              Bank, Easypaisa &amp; JazzCash accounts
            </div>
            <p className="text-sm text-slate-400">Add, edit, hide or delete the accounts where buyers send their money.</p>
          </div>
          <Link to="/admin/payment-methods" className="btn-gold">
            Manage payment accounts
          </Link>
        </div>

        <div>
          <label className="label">General payment note (shown to every buyer)</label>
          <textarea
            className="input"
            rows={3}
            maxLength={500}
            value={s.payments.instructions}
            onChange={(e) => setPay('instructions', e.target.value)}
            placeholder="e.g. Orders are verified within 2 hours between 10am and 6pm."
          />
        </div>
      </Section>

      {/* --------------------------------------------------------- currencies */}
      <Section
        title="Currencies & exchange rates"
        hint="Ticket prices are set in the base currency. Visitors can view prices in any enabled currency; the rate is how many units of that currency equal 1 unit of the base currency."
      >
        <div className="max-w-xs">
          <label className="label">Base currency</label>
          <select
            className="input"
            value={s.currency.base}
            onChange={(e) => setS((p) => ({ ...p, currency: { ...p.currency, base: e.target.value } }))}
          >
            {s.currency.options.filter((c) => c.code).map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} {c.name ? `- ${c.name}` : ''}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-slate-500">Changing the base does not convert existing campaign prices.</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2 pr-2">Code</th>
                <th className="px-2 py-2">Name</th>
                <th className="px-2 py-2">Symbol</th>
                <th className="px-2 py-2">Rate (per 1 {s.currency.base})</th>
                <th className="px-2 py-2">On</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {s.currency.options.map((c, i) => {
                const isBase = c.code === s.currency.base;
                return (
                  <tr key={i}>
                    <td className="py-2 pr-2">
                      <input className="input w-20 uppercase" maxLength={3} value={c.code} onChange={(e) => setCur(i, 'code', e.target.value.toUpperCase())} />
                    </td>
                    <td className="px-2 py-2">
                      <input className="input" value={c.name} onChange={(e) => setCur(i, 'name', e.target.value)} />
                    </td>
                    <td className="px-2 py-2">
                      <input className="input w-20" maxLength={6} value={c.symbol} onChange={(e) => setCur(i, 'symbol', e.target.value)} />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        className="input w-36"
                        type="number"
                        min="0"
                        step="any"
                        value={isBase ? 1 : c.rate}
                        disabled={isBase}
                        onChange={(e) => setCur(i, 'rate', e.target.value)}
                      />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-amber-400"
                        checked={isBase ? true : c.enabled}
                        disabled={isBase}
                        onChange={(e) => setCur(i, 'enabled', e.target.checked)}
                      />
                    </td>
                    <td className="py-2 text-right">
                      {!isBase && (
                        <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={() => removeCur(i)}>
                          Remove
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <button type="button" className="btn-ghost" onClick={addCur}>
          + Add currency
        </button>
        <p className="text-xs text-slate-500">
          The default rates are only a rough guide. Update them whenever the market moves. Each order locks in the rate at
          the moment it is placed.
        </p>
      </Section>

      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-slate-500">Last saved {dateTime(s.updatedAt)}</span>
        <button className="btn-gold" onClick={save} disabled={busy}>
          {busy ? 'Saving...' : 'Save all changes'}
        </button>
      </div>
    </div>
  );
}
