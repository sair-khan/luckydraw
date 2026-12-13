import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { getError } from '../api/client.js';
import { ErrorBox } from '../components/Spinner.jsx';
import OtpVerify from '../components/OtpVerify.jsx';
import AuthShell, { AuthHeading } from '../components/AuthShell.jsx';
import Icon from '../components/Icon.jsx';
import PasswordInput from '../components/PasswordInput.jsx';
import GoogleButton, { GOOGLE_CLIENT_ID } from '../components/GoogleButton.jsx';

export default function Login() {
  const { login, resendOtp } = useAuth();
  const [pending, setPending] = useState(null);
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ identifier: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const user = await login(form.identifier, form.password);
      const fallback = user.role === 'admin' ? '/admin' : '/';
      navigate(location.state?.from || fallback, { replace: true });
    } catch (err) {
      const d = err.response?.data?.details;
      if (d?.code === 'NOT_VERIFIED') {
        // Sign-up was never finished: send a fresh code and show the verify step.
        try {
          const sent = await resendOtp(d.identifier);
          setPending({ email: d.identifier, target: sent.target, sentVia: sent.sentVia, problems: sent.problems });
        } catch (e2) {
          // Cooldown still running: the earlier code is valid, so go to the verify step anyway.
          setPending({ email: d.identifier, target: '', sentVia: [] });
        }
      } else {
        setError(getError(err));
      }
    } finally {
      setBusy(false);
    }
  }

  if (pending) {
    return (
      <AuthShell aside={false}>
        <OtpVerify
          email={pending.email}
          target={pending.target}
          sentVia={pending.sentVia}
          problems={pending.problems}
          onBack={() => setPending(null)}
          onDone={(u) => navigate(location.state?.from || (u.role === 'admin' ? '/admin' : '/'), { replace: true })}
        />
      </AuthShell>
    );
  }

  return (
    <AuthShell aside={false}>
      <form onSubmit={submit} className="card w-full max-w-md space-y-5 p-6 sm:p-8">
        <AuthHeading icon="login" title="Welcome back">
          Log in to buy tickets and join live draws.
        </AuthHeading>
        <ErrorBox message={error} />
        <div>
          <label className="label" htmlFor="identifier">
            Email or mobile number
          </label>
          <input
            id="identifier"
            required
            autoComplete="username"
            className="input"
            value={form.identifier}
            onChange={(e) => setForm({ ...form, identifier: e.target.value })}
          />
        </div>
        <div>
          <label className="label" htmlFor="password">
            Password
          </label>
          <PasswordInput
            id="password"
            required
            autoComplete="current-password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
        </div>
        <button className="btn-primary w-full py-3" disabled={busy}>
          {busy ? 'Logging in...' : 'Log in'}
          {!busy && <Icon name="arrowRight" size={18} />}
        </button>
        {GOOGLE_CLIENT_ID && (
          <>
            <div className="flex items-center gap-3 text-xs uppercase tracking-wider text-slate-500">
              <span className="h-px flex-1 bg-white/10" />
              or
              <span className="h-px flex-1 bg-white/10" />
            </div>
            <GoogleButton
              text="signin_with"
              onDone={(u) => navigate(location.state?.from || (u.role === 'admin' ? '/admin' : '/'), { replace: true })}
              onError={setError}
            />
          </>
        )}
        <p className="text-center text-sm text-slate-400">
          New here?{' '}
          <Link to="/register" state={location.state} className="font-semibold text-brand-300 hover:underline">
            Create an account
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
