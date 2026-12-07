import { useState } from 'react';
import { PaymentLogo } from './PaymentMethodPicker.jsx';
import Icon from './Icon.jsx';

const TYPE_NAME = { easypaisa: 'EasyPaisa', jazzcash: 'JazzCash', bank: 'Bank Transfer' };

export function StepTitle({ n, children }) {
  return (
    <h2 className="flex items-center gap-3 text-lg font-bold text-white">
      <span className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-amber-400 text-sm font-black text-slate-900">
        {n}
      </span>
      {children}
    </h2>
  );
}

/** A large value with a large Copy button, like in a money transfer app. */
function BigCopy({ label, value, copyValue = value, mono = false, highlight = false }) {
  const [copied, setCopied] = useState(false);
  if (!value) return null;
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/50 px-4 py-3">
      <div className="min-w-0">
        <div className="text-xs text-slate-400">{label}</div>
        <div
          className={`break-all font-bold ${highlight ? 'text-2xl text-amber-300' : 'text-lg text-white'} ${
            mono ? 'font-mono' : ''
          }`}
        >
          {value}
        </div>
      </div>
      <button
        type="button"
        className="btn-ghost flex-none"
        aria-label={`Copy ${label}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(String(copyValue));
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            /* clipboard blocked: the value is still visible to copy by hand */
          }
        }}
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

/** Step 1: pick which of the admin's accounts to pay into. */
export function AccountChooser({ methods, current, disabled, onChoose }) {
  const isCurrent = (m) => m.type === current.type && m.accountNumber === current.accountNumber;

  return (
    <section className="space-y-3">
      <StepTitle n={1}>Choose where to send money</StepTitle>
      {methods.length === 0 ? (
        <p className="text-sm text-slate-300">{current.label}</p>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {methods.map((m) => (
            <button
              key={m.id}
              type="button"
              disabled={disabled}
              aria-pressed={isCurrent(m)}
              onClick={() => !isCurrent(m) && onChoose(m.id)}
              className={`relative flex min-h-[104px] min-w-0 flex-col items-center justify-center gap-2 rounded-xl border px-2 py-3 text-center transition ${
                isCurrent(m)
                  ? 'border-amber-400/80 bg-amber-400/10'
                  : 'border-slate-700 bg-slate-950/50 hover:border-slate-500'
              }`}
            >
              <PaymentLogo type={m.type} name={TYPE_NAME[m.type]} />
              <span className="max-w-full break-words text-xs font-semibold text-slate-100">{m.label}</span>
              {isCurrent(m) && <Icon name="check" size={16} className="absolute right-2 top-2 text-amber-300" />}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/** Step 2: exactly what to send and where. */
export function SendDetails({ method, amount, rawAmount, reference, instructions }) {
  const isBank = method.type === 'bank';
  const app = isBank ? 'your banking app' : `your ${TYPE_NAME[method.type]} app, another wallet or your bank app`;

  return (
    <section className="space-y-3">
      <StepTitle n={2}>Send the money</StepTitle>
      <p className="text-sm text-slate-300">Open {app}, then copy these details into it.</p>
      <BigCopy label="Amount to send" value={amount} copyValue={rawAmount} highlight />
      <BigCopy label={isBank ? 'Account number' : 'Mobile account number'} value={method.accountNumber} mono />
      <BigCopy label="Account holder name" value={method.accountTitle} />
      {isBank && <BigCopy label="Bank name" value={method.bankName} />}
      {isBank && <BigCopy label="IBAN" value={method.iban} mono />}
      {isBank && <BigCopy label="Branch" value={method.branch} />}
      <BigCopy label="Reference (write in remarks, if your app allows)" value={reference} mono />
      {method.instructions && <p className="text-sm text-slate-300">{method.instructions}</p>}
      {instructions && <p className="text-sm text-slate-400">{instructions}</p>}
    </section>
  );
}
