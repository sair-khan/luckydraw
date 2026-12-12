import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { getError } from '../api/client.js';
import { ErrorBox } from './Spinner.jsx';
import { AuthHeading } from './AuthShell.jsx';

const where = {
  whatsapp: (n) => `We sent a 6-digit code to your WhatsApp ${n}.`,
  sms: (n) => `We sent a 6-digit code by SMS to your phone ${n}.`,
  email: (e) => `We sent a 6-digit code to your email ${e}.`,
  console: () => 'Developer mode: the code was printed in the server console.',
};

/** Step 2 of sign-up: type the code, verify, and the account is logged in. */
export default function OtpVerify({ email, target, sentVia = [], problems = [], onDone, onBack }) {
  const { verifyOtp, resendOtp } = useAuth();
  const [code, setCode] = useState('');
  const [via, setVia] = useState(sentVia);
  const [issues, setIssues] = useState(problems);
  const [number, setNumber] = useState(target);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(60);

  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const user = await verifyOtp(email, code);
      onDone(user);
    } catch (err) {
      setError(getError(err));
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setError('');
    try {
      const data = await resendOtp(email);
      setVia(data.sentVia || []);
      setIssues(data.problems || []);
      if (data.target) setNumber(data.target);
      setWait(60);
    } catch (err) {
      setError(getError(err));
    }
  }

  const channel = ['whatsapp', 'sms', 'email', 'console'].find((c) => via.includes(c));
  const message = channel ? where[channel](number) : `Enter the code we sent for ${email}.`;

  return (
    <form onSubmit={submit} className="card w-full max-w-md space-y-5 p-6 sm:p-8">
      <AuthHeading icon="shield" title="Verify your account">
        {message} It expires in 10 minutes.
      </AuthHeading>
      <ErrorBox message={error} />
      {issues.length > 0 && (
        <p className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-sm text-amber-200">
          The message was not delivered. {issues.join(' ')}
        </p>
      )}
      <div>
        <label className="label" htmlFor="otp">
          Verification code
        </label>
        <input
          id="otp"
          required
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          className="input py-4 text-center font-mono text-3xl tracking-[0.5em]"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="------"
        />
      </div>
      <button className="btn-primary w-full py-3" disabled={busy || code.length !== 6}>
        {busy ? 'Verifying...' : 'Verify and continue'}
      </button>
      <div className="flex items-center justify-between text-sm text-slate-400">
        <button type="button" onClick={resend} disabled={wait > 0} className="font-semibold text-brand-300 hover:underline disabled:opacity-50 disabled:no-underline">
          {wait > 0 ? `Resend code in ${wait}s` : 'Resend code'}
        </button>
        {onBack && (
          <button type="button" onClick={onBack} className="hover:underline">
            Back
          </button>
        )}
      </div>
    </form>
  );
}
