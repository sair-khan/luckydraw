import { useState } from 'react';
import { Link } from 'react-router-dom';

/**
 * Payment methods shown at checkout, in display order.
 * A method is selectable only when the admin has enabled it (and entered its account details).
 */
const METHOD_ORDER = [
  { type: 'easypaisa', name: 'EasyPaisa' },
  { type: 'jazzcash', name: 'JazzCash' },
  { type: 'bank', name: 'Bank Transfer' },
];

const iconProps = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
};

const BankIcon = ({ className }) => (
  <svg {...iconProps} className={className}>
    <path d="M3 10l9-6 9 6" />
    <path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8" />
    <path d="M3 21h18" />
  </svg>
);

const WalletIcon = ({ className }) => (
  <svg {...iconProps} className={className}>
    <rect x="3" y="6" width="18" height="13" rx="2.5" />
    <path d="M3 10h18" />
    <circle cx="16.5" cy="14.5" r="1" />
  </svg>
);

/**
 * Official brand logos are NOT bundled with the code. Place the files supplied by each brand in
 * client/public/payment-logos/ as easypaisa.svg|png and jazzcash.svg|png (see the README there).
 * Until a file exists, a neutral icon is shown instead of an imitation logo.
 */
export function PaymentLogo({ type, name, className = '' }) {
  const sources = [`/payment-logos/${type}.svg`, `/payment-logos/${type}.png`];
  const [attempt, setAttempt] = useState(0);

  if (type === 'bank') return <BankIcon className={`h-8 w-8 text-amber-300 ${className}`} />;

  if (attempt >= sources.length) return <WalletIcon className={`h-8 w-8 text-slate-400 ${className}`} />;

  // Brand marks are designed for light backgrounds, so they sit on a white tile in the dark theme.
  return (
    <span className={`flex h-9 max-w-full items-center rounded-md bg-white px-2 py-1 ${className}`}>
      <img
        src={sources[attempt]}
        alt={name}
        className="h-full w-auto min-w-0 max-w-[80px] object-contain"
        loading="lazy"
        onError={() => setAttempt((n) => n + 1)}
      />
    </span>
  );
}

function Detail({ label, value, mono = false }) {
  if (!value) return null;
  return (
    <div className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <dt className="text-[11px] uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className={`min-w-0 break-all text-sm font-semibold text-slate-100 sm:text-right ${mono ? 'font-mono' : ''}`}>
        {value}
      </dd>
    </div>
  );
}

function AccountDetails({ method }) {
  const isBank = method.type === 'bank';
  return (
    <div className="mt-3" aria-live="polite">
      <div className="mb-1.5 text-xs font-semibold text-slate-400">Send your payment to</div>
      <dl className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950/40 px-4">
        <Detail label="Account holder" value={method.accountTitle} />
        {isBank && <Detail label="Bank" value={method.bankName} />}
        <Detail label="Account number" value={method.accountNumber} mono />
        {isBank && <Detail label="IBAN" value={method.iban} mono />}
        {isBank && <Detail label="Branch" value={method.branch} />}
      </dl>
    </div>
  );
}

/**
 * Interactive, keyboard-accessible method selector (native radios, styled via Tailwind `peer`).
 * `value` and `onChange` use the account id, which is what the order API expects.
 */
export default function PaymentMethodPicker({ methods, value, onChange }) {
  const selected = methods.find((m) => m.id === value);
  const sameType = selected ? methods.filter((m) => m.type === selected.type) : [];

  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">Payment method</legend>

      <div className="grid grid-cols-3 gap-2">
        {METHOD_ORDER.map(({ type, name }) => {
          const first = methods.find((m) => m.type === type); // list arrives in the admin's sort order
          const available = Boolean(first);
          return (
            <label
              key={type}
              className={`relative block min-w-0 ${available ? 'cursor-pointer' : 'cursor-not-allowed opacity-45'}`}
            >
              <input
                type="radio"
                name="payment-method"
                value={type}
                className="peer sr-only"
                disabled={!available}
                checked={selected?.type === type}
                onChange={() => onChange(first.id)}
              />
              <span
                className={`flex h-full min-h-[96px] flex-col items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-950/50 px-1.5 py-3 text-center transition peer-checked:border-amber-400/80 peer-checked:bg-amber-400/10 peer-checked:shadow-glow peer-focus-visible:ring-2 peer-focus-visible:ring-amber-400/60 ${
                  available ? 'hover:border-slate-500' : ''
                }`}
              >
                <PaymentLogo type={type} name={name} />
                <span className="text-[11px] font-semibold leading-tight text-slate-200 sm:text-xs">{name}</span>
                {!available && (
                  <span className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">Unavailable</span>
                )}
              </span>
              <span
                aria-hidden="true"
                className="absolute right-1.5 top-1.5 hidden h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-[10px] font-black text-slate-900 peer-checked:flex"
              >
                ✓
              </span>
            </label>
          );
        })}
      </div>

      {/* Only shown when the admin has more than one account of the selected type. */}
      {sameType.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {sameType.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={m.id === value}
              onClick={() => onChange(m.id)}
              className={`max-w-full break-words rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                m.id === value
                  ? 'border-amber-400/80 bg-amber-400/10 text-white'
                  : 'border-slate-700 bg-slate-950/50 text-slate-300 hover:border-slate-500'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      )}

      {selected && <AccountDetails method={selected} />}
      {selected?.instructions && <p className="mt-2 text-sm text-slate-400">{selected.instructions}</p>}

      {methods.length === 0 && (
        <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
          Online payments are not set up yet. Please{' '}
          <Link to="/contact" className="underline">
            contact us
          </Link>{' '}
          to buy tickets.
        </p>
      )}
    </fieldset>
  );
}
