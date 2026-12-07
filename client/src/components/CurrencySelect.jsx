import { useSettings } from '../context/SettingsContext.jsx';

/** Lets visitors view all prices in another currency (rates are set by the admin). */
export default function CurrencySelect({ className = '' }) {
  const { options, currency, setCurrency } = useSettings();
  if (options.length < 2) return null;

  return (
    <label className={`inline-flex items-center gap-1.5 ${className}`}>
      <span className="sr-only">Currency</span>
      <select
        value={currency}
        onChange={(e) => setCurrency(e.target.value)}
        className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm font-semibold text-slate-200 outline-none focus:border-brand-400"
        aria-label="Display currency"
      >
        {options.map((o) => (
          <option key={o.code} value={o.code}>
            {o.code}
          </option>
        ))}
      </select>
    </label>
  );
}
