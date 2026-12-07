import { useState } from 'react';
import { BANKS } from '../lib/banks.js';

/** Searchable list of banks and wallets. */
export default function BankSelect({ value, onChange }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const matches = BANKS.filter((b) => b.toLowerCase().includes(q));
  if (!matches.includes('Other')) matches.push('Other');

  return (
    <div>
      <label className="label" htmlFor="bank-search">Your bank / wallet *</label>
      <input
        id="bank-search"
        type="search"
        className="input"
        placeholder="Search your bank name..."
        autoComplete="off"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.preventDefault();
        }}
      />
      <div className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-white/10 bg-slate-950/60 p-1">
        {matches.map((bank) => (
          <button
            key={bank}
            type="button"
            aria-pressed={value === bank}
            className={`block w-full rounded-lg px-3 py-2 text-left text-sm ${
              value === bank ? 'bg-brand-600 text-white' : 'text-slate-300 hover:bg-white/10'
            }`}
            onClick={() => onChange(bank)}
          >
            {bank}
          </button>
        ))}
      </div>
      <p className="mt-1 text-xs text-slate-400">{value ? `Selected: ${value}` : 'No bank selected yet.'}</p>
    </div>
  );
}
