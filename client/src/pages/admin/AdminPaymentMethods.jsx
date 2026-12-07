import { useCallback, useEffect, useState } from 'react';
import api, { getError } from '../../api/client.js';
import Spinner, { ErrorBox, SuccessBox } from '../../components/Spinner.jsx';
import Icon from '../../components/Icon.jsx';
import { METHOD_ICON_NAME } from '../../lib/format.js';

const TYPES = [
  { type: 'bank', label: 'Bank account', short: 'Bank' },
  { type: 'easypaisa', label: 'Easypaisa', short: 'Easypaisa' },
  { type: 'jazzcash', label: 'JazzCash', short: 'JazzCash' },
];

const emptyForm = (type) => ({
  type,
  label: '',
  accountTitle: '',
  accountNumber: '',
  bankName: '',
  iban: '',
  branch: '',
  instructions: '',
});

function Field({ label, hint, className = '', children }) {
  return (
    <div className={className}>
      <label className="label">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function AccountForm({ initial, editing, onCancel, onSaved, setFlash }) {
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isBank = form.type === 'bank';
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (editing) await api.put(`/admin/payment-methods/${editing}`, form);
      else await api.post('/admin/payment-methods', form);
      setFlash(editing ? 'Account updated.' : 'Account added. Buyers can choose it right now.');
      onSaved();
    } catch (err) {
      setError(getError(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-5 border-amber-400/40 p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">
          {editing ? 'Edit account' : 'Add account'} · <Icon name={METHOD_ICON_NAME[form.type]} size={20} className="inline" />{' '}
          {TYPES.find((t) => t.type === form.type)?.label}
        </h2>
      </div>

      {!editing && (
        <div className="grid grid-cols-3 gap-2">
          {TYPES.map((t) => (
            <button
              key={t.type}
              type="button"
              onClick={() => setForm((f) => ({ ...emptyForm(t.type), ...{ label: f.label } }))}
              className={`rounded-xl border px-2 py-3 text-center text-sm font-semibold transition ${
                form.type === t.type
                  ? 'border-amber-400/70 bg-amber-400/10 text-white'
                  : 'border-slate-700 bg-slate-950/50 text-slate-300 hover:border-slate-500'
              }`}
            >
              <Icon name={METHOD_ICON_NAME[t.type]} size={22} className="mx-auto mb-1" />
              {t.short}
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Account holder name *">
          <input className="input" required minLength={2} value={form.accountTitle} onChange={set('accountTitle')} placeholder="Name on the account" />
        </Field>
        <Field label={isBank ? 'Account number *' : 'Mobile account number *'}>
          <input
            className="input"
            required
            value={form.accountNumber}
            onChange={set('accountNumber')}
            inputMode={isBank ? 'text' : 'tel'}
            placeholder={isBank ? '0123456789' : '0300 1234567'}
          />
        </Field>
        {isBank && (
          <>
            <Field label="Bank name *">
              <input className="input" required value={form.bankName} onChange={set('bankName')} placeholder="e.g. HBL, Meezan Bank" />
            </Field>
            <Field label="IBAN (optional)">
              <input className="input" value={form.iban} onChange={set('iban')} placeholder="PK00 XXXX 0000 0000 0000 0000" />
            </Field>
            <Field label="Branch (optional)" className="sm:col-span-2">
              <input className="input" value={form.branch} onChange={set('branch')} />
            </Field>
          </>
        )}
        <Field
          label="Name shown to buyers (optional)"
          hint={`Leave empty to show "${isBank ? 'Bank transfer' : TYPES.find((t) => t.type === form.type)?.label}".`}
          className="sm:col-span-2"
        >
          <input className="input" value={form.label} onChange={set('label')} maxLength={80} />
        </Field>
        <Field label="Note for buyers (optional)" className="sm:col-span-2">
          <input className="input" value={form.instructions} onChange={set('instructions')} maxLength={300} placeholder="e.g. Send from your own account only." />
        </Field>
      </div>

      <ErrorBox message={error} />

      <div className="flex flex-wrap gap-2">
        <button className="btn-gold" disabled={busy}>
          {busy ? 'Saving...' : editing ? 'Save changes' : 'Add account'}
        </button>
        <button type="button" className="btn-ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function AccountCard({ m, onEdit, onChanged, setFlash, setError }) {
  const [busy, setBusy] = useState(false);

  async function toggle() {
    setBusy(true);
    try {
      await api.patch(`/admin/payment-methods/${m.id}`, { isActive: !m.isActive });
      setFlash(m.isActive ? 'Account hidden from buyers.' : 'Account is now shown to buyers.');
      onChanged();
    } catch (err) {
      setError(getError(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Delete "${m.label}"? Past orders keep their own copy of these details.`)) return;
    setBusy(true);
    try {
      await api.delete(`/admin/payment-methods/${m.id}`);
      setFlash('Account deleted.');
      onChanged();
    } catch (err) {
      setError(getError(err));
      setBusy(false);
    }
  }

  return (
    <div className={`card space-y-3 p-4 sm:p-5 ${m.isActive ? '' : 'opacity-70'}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="icon-tile">
            <Icon name={METHOD_ICON_NAME[m.type] || 'wallet'} size={22} />
          </span>
          <div className="min-w-0">
            <div className="truncate font-bold text-white">{m.label}</div>
            <div className="text-xs capitalize text-slate-500">{m.type}</div>
          </div>
        </div>
        <span className={`chip ${m.isActive ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-700/60 text-slate-400'}`}>
          {m.isActive ? 'Shown to buyers' : 'Hidden'}
        </span>
      </div>

      <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs uppercase tracking-wide text-slate-500">Account holder</dt>
          <dd className="break-words font-semibold text-slate-100">{m.accountTitle}</dd>
        </div>
        <div>
          <dt className="text-xs uppercase tracking-wide text-slate-500">Number</dt>
          <dd className="break-all font-mono font-semibold text-slate-100">{m.accountNumber}</dd>
        </div>
        {m.bankName && (
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-500">Bank</dt>
            <dd className="font-semibold text-slate-100">{m.bankName}</dd>
          </div>
        )}
        {m.iban && (
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-500">IBAN</dt>
            <dd className="break-all font-mono text-slate-100">{m.iban}</dd>
          </div>
        )}
      </dl>

      <div className="flex flex-wrap gap-2 pt-1">
        <button className="btn-ghost px-3 py-1.5" onClick={() => onEdit(m)} disabled={busy}>
          Edit
        </button>
        <button className="btn-ghost px-3 py-1.5" onClick={toggle} disabled={busy}>
          {m.isActive ? 'Hide' : 'Show'}
        </button>
        <button className="btn-danger ml-auto px-3 py-1.5" onClick={remove} disabled={busy}>
          Delete
        </button>
      </div>
    </div>
  );
}

export default function AdminPaymentMethods() {
  const [methods, setMethods] = useState(null);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState('');
  // null = closed, { initial, editing } = form open
  const [formState, setFormState] = useState(null);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/admin/payment-methods');
      setMethods(data.methods);
      setError('');
    } catch (err) {
      setError(getError(err));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openAdd = (type = 'bank') => {
    setFlash('');
    setFormState({ initial: emptyForm(type), editing: null });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const openEdit = (m) => {
    setFlash('');
    setFormState({
      initial: {
        type: m.type,
        label: m.label === TYPES.find((t) => t.type === m.type)?.label || m.label === 'Bank transfer' ? '' : m.label,
        accountTitle: m.accountTitle,
        accountNumber: m.accountNumber,
        bankName: m.bankName,
        iban: m.iban,
        branch: m.branch,
        instructions: m.instructions,
      },
      editing: m.id,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const saved = () => {
    setFormState(null);
    load();
  };

  const activeCount = methods ? methods.filter((m) => m.isActive).length : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black">Payment accounts</h1>
          <p className="text-sm text-slate-400">
            The Bank, Easypaisa and JazzCash accounts where buyers send their money.
          </p>
        </div>
        {!formState && (
          <button className="btn-gold" onClick={() => openAdd('bank')}>
            + Add account
          </button>
        )}
      </div>

      <ErrorBox message={error} />
      <SuccessBox message={flash} />

      {formState && (
        <AccountForm
          key={formState.editing || 'new'}
          initial={formState.initial}
          editing={formState.editing}
          onCancel={() => setFormState(null)}
          onSaved={saved}
          setFlash={setFlash}
        />
      )}

      {!methods && !error && <Spinner label="Loading accounts..." />}

      {methods && methods.length > 0 && activeCount === 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          None of your accounts is shown to buyers right now. Use <b>Show</b> on an account so people can pay.
        </div>
      )}

      {methods && methods.length === 0 && !formState && (
        <div className="card space-y-4 p-6 text-center sm:p-10">
          <Icon name="bank" size={48} className="mx-auto text-brand-200" />
          <h2 className="text-lg font-bold">Add your first payment account</h2>
          <p className="mx-auto max-w-md text-sm text-slate-400">
            Buyers cannot pay until you add at least one account. Pick the type you want to receive money in:
          </p>
          <div className="mx-auto grid max-w-md grid-cols-3 gap-2">
            {TYPES.map((t) => (
              <button key={t.type} className="btn-ghost flex-col py-4" onClick={() => openAdd(t.type)}>
                <Icon name={METHOD_ICON_NAME[t.type]} size={24} />
                {t.short}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {methods?.map((m) => (
          <AccountCard key={m.id} m={m} onEdit={openEdit} onChanged={load} setFlash={setFlash} setError={setError} />
        ))}
      </div>

      {methods && methods.length > 0 && !formState && (
        <p className="text-xs text-slate-500">
          Buyers pick one of the shown accounts on the Buy Ticket page, send the money, then enter their transaction ID.
          You approve the order under Payments.
        </p>
      )}
    </div>
  );
}
