import { useState } from 'react';
import api, { getError } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useSettings } from '../context/SettingsContext.jsx';
import { ErrorBox, SuccessBox } from '../components/Spinner.jsx';
import Icon from '../components/Icon.jsx';

const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : null);

function InfoItem({ icon, label, children }) {
  return (
    <div className="flex gap-3">
      <span className="icon-tile">
        <Icon name={icon} size={20} />
      </span>
      <div>
        <div className="text-xs uppercase tracking-wide text-slate-500">{label}</div>
        <div className="font-semibold text-slate-100">{children}</div>
      </div>
    </div>
  );
}

export default function Contact() {
  const { user } = useAuth();
  const { settings } = useSettings();
  const c = settings.contact;
  const [form, setForm] = useState({ name: user?.name || '', email: user?.email || '', subject: '', message: '', website: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const hasInfo = c.email || c.phone || c.whatsapp || c.address || c.hours || c.facebook || c.instagram;
  const waLink = c.whatsapp ? `https://wa.me/${c.whatsapp.replace(/\D/g, '')}` : null;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setSent('');
    try {
      const { data } = await api.post('/contact', form);
      setSent(data.message);
      setForm((f) => ({ ...f, subject: '', message: '' }));
    } catch (err) {
      setError(getError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container-page max-w-5xl py-10">
      <div className="mb-8">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300">Contact</p>
        <h1 className="mt-1 text-4xl font-black">We'd love to hear from you</h1>
        <p className="mt-2 max-w-xl text-slate-400">
          Questions about a draw, a payment or your account? Send us a message and we will reply as soon as we can.
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
        <form onSubmit={submit} className="card space-y-4 p-6">
          {/* Honeypot: hidden from people, bots fill it in */}
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            value={form.website}
            onChange={set('website')}
            className="hidden"
            aria-hidden="true"
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="c-name">Your name</label>
              <input id="c-name" className="input" required minLength={2} value={form.name} onChange={set('name')} />
            </div>
            <div>
              <label className="label" htmlFor="c-email">Email</label>
              <input id="c-email" type="email" className="input" required value={form.email} onChange={set('email')} />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="c-subject">Subject</label>
            <input id="c-subject" className="input" required minLength={3} value={form.subject} onChange={set('subject')} />
          </div>
          <div>
            <label className="label" htmlFor="c-message">Message</label>
            <textarea
              id="c-message"
              rows={6}
              className="input resize-y"
              required
              minLength={10}
              maxLength={3000}
              value={form.message}
              onChange={set('message')}
              placeholder="If your message is about a payment, include your order reference."
            />
          </div>
          <ErrorBox message={error} />
          <SuccessBox message={sent} />
          <button className="btn-gold" disabled={busy}>
            {busy ? 'Sending...' : 'Send message'}
          </button>
        </form>

        <aside className="card space-y-5 self-start p-6">
          <h2 className="text-lg font-bold">Contact details</h2>
          {!hasInfo && <p className="text-sm text-slate-400">Use the form and we will get back to you by email.</p>}
          {c.email && (
            <InfoItem icon="mail" label="Email">
              <a className="hover:text-amber-300" href={`mailto:${c.email}`}>{c.email}</a>
            </InfoItem>
          )}
          {c.phone && (
            <InfoItem icon="phone" label="Phone">
              <a className="hover:text-amber-300" href={`tel:${c.phone.replace(/\s/g, '')}`}>{c.phone}</a>
            </InfoItem>
          )}
          {c.whatsapp && (
            <InfoItem icon="message" label="WhatsApp">
              <a className="hover:text-amber-300" href={waLink} target="_blank" rel="noreferrer">{c.whatsapp}</a>
            </InfoItem>
          )}
          {c.address && <InfoItem icon="mapPin" label="Address"><span className="whitespace-pre-line">{c.address}</span></InfoItem>}
          {c.hours && <InfoItem icon="clock" label="Support hours">{c.hours}</InfoItem>}
          {(safeUrl(c.facebook) || safeUrl(c.instagram)) && (
            <div className="flex gap-2 pt-1">
              {safeUrl(c.facebook) && (
                <a className="btn-ghost px-3 py-1.5" href={c.facebook} target="_blank" rel="noreferrer">Facebook</a>
              )}
              {safeUrl(c.instagram) && (
                <a className="btn-ghost px-3 py-1.5" href={c.instagram} target="_blank" rel="noreferrer">Instagram</a>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
