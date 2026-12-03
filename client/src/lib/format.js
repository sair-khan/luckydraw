const CURRENCY = import.meta.env.VITE_CURRENCY || 'USD';

export const money = (n) =>
  new Intl.NumberFormat(undefined, { style: 'currency', currency: CURRENCY, maximumFractionDigits: 0 }).format(
    Number(n) || 0
  );

export const num = (n) => new Intl.NumberFormat().format(Number(n) || 0);

export const percent = (n) => `${((Number(n) || 0) * 100).toFixed(1)}%`;

export const dateTime = (d) =>
  d
    ? new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : '-';

export const STATUS_META = {
  draft: { label: 'Draft', className: 'bg-slate-700/60 text-slate-200' },
  active: { label: 'Tickets on sale', className: 'bg-emerald-500/15 text-emerald-300' },
  sales_closed: { label: 'Sales closed', className: 'bg-amber-500/15 text-amber-300' },
  live: { label: 'LIVE NOW', className: 'bg-rose-500/20 text-rose-300' },
  completed: { label: 'Completed', className: 'bg-brand-500/20 text-brand-200' },
  cancelled: { label: 'Cancelled', className: 'bg-slate-700/60 text-slate-400' },
};

export const ordinalPrize = (tier) => (tier === 1 ? 'Grand Prize' : `Tier ${tier}`);
