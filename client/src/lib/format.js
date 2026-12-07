/**
 * Money / currency helpers.
 *
 * All campaign prices are stored in the platform's BASE currency (set by the admin).
 * `money(n)` converts a base-currency amount into the visitor's chosen display currency
 * using the admin's exchange rates, so every existing screen converts automatically.
 * Inside /admin everything is shown in the base currency (accounting view).
 */

let active = { base: 'PKR', code: 'PKR', rate: 1 };

/** Called by SettingsProvider whenever the settings or the chosen currency change. */
export function setCurrencyContext(ctx) {
  active = { ...active, ...ctx };
}

export const getCurrencyContext = () => active;

function fmt(amount, code) {
  const value = Number(amount) || 0;
  const digits = code === 'PKR' || Math.abs(value) >= 1000 ? 0 : 2;
  const fraction = digits === 0 || Number.isInteger(value) ? 0 : 2;
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: code,
      minimumFractionDigits: fraction,
      maximumFractionDigits: digits,
    }).format(value);
  } catch {
    return `${code} ${value.toFixed(digits)}`;
  }
}

const inAdmin = () => typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');

/** Base-currency amount -> display currency (base currency inside /admin). */
export const money = (baseAmount) => {
  const value = Number(baseAmount) || 0;
  if (inAdmin()) return fmt(value, active.base);
  return fmt(value * active.rate, active.code);
};

/** Always the base currency. */
export const moneyBase = (baseAmount) => fmt(baseAmount, active.base);

/** An amount that is already in `code` (e.g. what an order asks the buyer to pay). */
export const moneyIn = (amount, code) => fmt(amount, code || active.base);

export const num = (n) => new Intl.NumberFormat().format(Number(n) || 0);

export const percent = (n) => `${((Number(n) || 0) * 100).toFixed(1)}%`;

export const dateTime = (d) =>
  d ? new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '-';

export const STATUS_META = {
  draft: { label: 'Draft', className: 'bg-slate-700/60 text-slate-200 ring-1 ring-inset ring-white/10' },
  active: { label: 'Tickets on sale', className: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-inset ring-emerald-400/25' },
  sales_closed: { label: 'Sales closed', className: 'bg-amber-500/15 text-amber-300 ring-1 ring-inset ring-amber-400/25' },
  live: { label: 'LIVE NOW', className: 'bg-rose-500/20 text-rose-300 ring-1 ring-inset ring-rose-400/30' },
  completed: { label: 'Completed', className: 'bg-brand-500/20 text-brand-200 ring-1 ring-inset ring-brand-400/30' },
  cancelled: { label: 'Cancelled', className: 'bg-slate-700/60 text-slate-400 ring-1 ring-inset ring-white/10' },
};

export const ORDER_STATUS_META = {
  pending: { label: 'Awaiting payment', className: 'bg-amber-500/15 text-amber-300 ring-1 ring-inset ring-amber-400/25' },
  submitted: { label: 'Verifying payment', className: 'bg-sky-500/15 text-sky-300 ring-1 ring-inset ring-sky-400/25' },
  approved: { label: 'Paid', className: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-inset ring-emerald-400/25' },
  rejected: { label: 'Rejected', className: 'bg-rose-500/20 text-rose-300 ring-1 ring-inset ring-rose-400/30' },
  cancelled: { label: 'Cancelled', className: 'bg-slate-700/60 text-slate-400 ring-1 ring-inset ring-white/10' },
};

/** Names for the shared <Icon> component. */
export const METHOD_ICON_NAME = { bank: 'bank', easypaisa: 'wallet', jazzcash: 'phone' };

export const METHOD_ICON = { bank: '🏦', easypaisa: '📱', jazzcash: '📲' };

export const ordinalPrize = (tier) => (tier === 1 ? 'Grand Prize' : `Tier ${tier}`);
