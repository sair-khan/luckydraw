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

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ name: '', contact: '', password: '' });
  const [pending, setPending] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await register(form.name, 'email', form.contact, form.password);
      setPending(data);
    } catch (err) {
      setError(getError(err));
    } finally {
      setBusy(false);
    }
  }

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  // With Google sign-in set up, only Google-verified emails can create an account.
  if (GOOGLE_CLIENT_ID) {
    return (
      <AuthShell aside={false}>
        <div className="card w-full max-w-md space-y-5 p-6 sm:p-8">
          <AuthHeading icon="userPlus" title="Create your account">
            Sign up with your Google account. Only real, Google-verified emails can join.
          </AuthHeading>
          <ErrorBox message={error} />
          <GoogleButton
            text="signup_with"
            onDone={(u) => navigate(location.state?.from || (u.role === 'admin' ? '/admin' : '/'), { replace: true })}
            onError={setError}
          />
          <p className="text-center text-sm text-slate-400">
            Already registered?{' '}
            <Link to="/login" state={location.state} className="font-semibold text-brand-300 hover:underline">
              Log in
            </Link>
          </p>
        </div>
      </AuthShell>
    );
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
          onDone={() => navigate(location.state?.from || '/', { replace: true })}
        />
      </AuthShell>
    );
  }

  return (
    <AuthShell aside={false}>
      <form onSubmit={submit} className="card w-full max-w-md space-y-5 p-6 sm:p-8">
        <AuthHeading icon="userPlus" title="Create your account">
          Enter your details to sign up. We will email you a 6-digit code to confirm your address.
        </AuthHeading>
        <ErrorBox message={error} />

        <div>
          <label className="label" htmlFor="name">
            Full name
          </label>
          <input id="name" required minLength={2} autoComplete="name" className="input" value={form.name} onChange={set('name')} />
        </div>

        <div>
          <label className="label" htmlFor="contact">
            Email
          </label>
          <input
            id="contact"
            type="email"
            required
            autoComplete="email"
            className="input"
            value={form.contact}
            onChange={set('contact')}
          />
          <p className="mt-1 text-xs text-slate-500">Use a real email address you can open. We send the code there.</p>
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
          <p className="mt-1 text-xs text-slate-500">At least 8 characters, with letters and numbers.</p>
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
