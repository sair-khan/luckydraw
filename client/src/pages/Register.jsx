import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { getError } from '../api/client.js';
import { ErrorBox } from '../components/Spinner.jsx';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await register(form.name, form.email, form.password);
      navigate(location.state?.from || '/', { replace: true });
    } catch (err) {
      setError(getError(err));
    } finally {
      setBusy(false);
    }
  }

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  return (
    <div className="container-page flex justify-center py-16">
      <form onSubmit={submit} className="card w-full max-w-md space-y-5 p-8">
        <div>
          <h1 className="text-2xl font-extrabold">Create your account</h1>
          <p className="text-sm text-slate-400">It takes less than a minute.</p>
        </div>
        <ErrorBox message={error} />
        <div>
          <label className="label" htmlFor="name">
            Full name
          </label>
          <input id="name" required minLength={2} className="input" value={form.name} onChange={set('name')} />
        </div>
        <div>
          <label className="label" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            className="input"
            value={form.email}
            onChange={set('email')}
          />
        </div>
        <div>
          <label className="label" htmlFor="password">
            Password
          </label>
          <input
            id="password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            className="input"
            value={form.password}
            onChange={set('password')}
          />
          <p className="mt-1 text-xs text-slate-500">At least 8 characters.</p>
        </div>
        <button className="btn-primary w-full py-3" disabled={busy}>
          {busy ? 'Creating account...' : 'Sign up'}
        </button>
        <p className="text-center text-sm text-slate-400">
          Already registered?{' '}
          <Link to="/login" state={location.state} className="font-semibold text-brand-300 hover:underline">
            Log in
          </Link>
        </p>
      </form>
    </div>
  );
}
