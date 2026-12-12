import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { getError } from '../api/client.js';
import { ErrorBox } from '../components/Spinner.jsx';
import OtpVerify from '../components/OtpVerify.jsx';
import AuthShell, { AuthHeading } from '../components/AuthShell.jsx';
import Icon from '../components/Icon.jsx';
import PasswordInput from '../components/PasswordInput.jsx';

const METHODS = [
  { id: 'email', label: 'Email', icon: 'mail', hint: 'We email you a 6-digit code.' },
  { id: 'whatsapp', label: 'WhatsApp', icon: 'message', hint: 'We send a 6-digit code to your WhatsApp.' },
  { id: 'sms', label: 'Phone', icon: 'phone', hint: 'We send a 6-digit code by SMS.' },
];

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [method, setMethod] = useState('email');
  const [form, setForm] = useState({ name: '', contact: '', password: '' });
  const [pending, setPending] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await register(form.name, method, form.contact, form.password);
      setPending(data);
    } catch (err) {
      setError(getError(err));
    } finally {
      setBusy(false);
    }
  }

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const current = METHODS.find((m) => m.id === method);

  function chooseMethod(id) {
    setMethod(id);
    setForm((f) => ({ ...f, contact: '' }));
    setError('');
  }

  if (pending) {
    return (
      <AuthShell>
        <OtpVerify
          email={pending.email}
          target={pending.target}
          sentVia={pending.sentVia}
          problems={pending.problems}
          onBack={() => setPending(null)}
          onDone={() => navigate(location.state?.from || '/', { replace: true })}
        />
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <form onSubmit={submit} className="card w-full max-w-md space-y-5 p-6 sm:p-8">
        <AuthHeading icon="userPlus" title="Create your account">
          Choose how you want to sign up. It takes less than a minute.
        </AuthHeading>
        <ErrorBox message={error} />

        <div role="radiogroup" aria-label="Sign up with" className="grid grid-cols-3 gap-2">
          {METHODS.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={method === m.id}
              onClick={() => chooseMethod(m.id)}
              className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-xs font-semibold transition ${
                method === m.id
                  ? 'border-brand-400/70 bg-brand-500/15 text-white shadow-[0_0_24px_-8px_rgba(139,92,246,0.8)]'
                  : 'border-white/10 bg-slate-950/50 text-slate-300 hover:border-white/25'
              }`}
            >
              <Icon name={m.icon} size={22} />
              {m.label}
            </button>
          ))}
        </div>

        <div>
          <label className="label" htmlFor="name">
            Full name
          </label>
          <input id="name" required minLength={2} autoComplete="name" className="input" value={form.name} onChange={set('name')} />
        </div>

        <div>
          <label className="label" htmlFor="contact">
            {method === 'email' ? 'Email' : method === 'whatsapp' ? 'WhatsApp number' : 'Phone number'}
          </label>
          {method === 'email' ? (
            <input
              id="contact"
              key="email"
              type="email"
              required
              autoComplete="email"
              className="input"
              value={form.contact}
              onChange={set('contact')}
            />
          ) : (
            <input
              id="contact"
              key="number"
              type="tel"
              required
              autoComplete="tel"
              pattern="[+0-9 \-]{10,20}"
              placeholder="+923001234567"
              className="input"
              value={form.contact}
              onChange={set('contact')}
            />
          )}
          <p className="mt-1 text-xs text-slate-500">{current.hint}</p>
        </div>

        <div>
          <label className="label" htmlFor="password">
            Password
          </label>
          <PasswordInput
            id="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={form.password}
            onChange={set('password')}
          />
          <p className="mt-1 text-xs text-slate-500">At least 8 characters.</p>
        </div>
        <button className="btn-primary w-full py-3" disabled={busy}>
          {busy ? 'Sending code...' : 'Send verification code'}
          {!busy && <Icon name="arrowRight" size={18} />}
        </button>
        <p className="text-center text-sm text-slate-400">
          Already registered?{' '}
          <Link to="/login" state={location.state} className="font-semibold text-brand-300 hover:underline">
            Log in
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
