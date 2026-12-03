import { STATUS_META } from '../lib/format.js';

export default function StatusBadge({ status }) {
  const meta = STATUS_META[status] || { label: status, className: 'bg-slate-700 text-slate-200' };
  return (
    <span className={`chip ${meta.className}`}>
      {status === 'live' && <span className="mr-1.5 h-2 w-2 animate-pulse rounded-full bg-rose-400" />}
      {meta.label}
    </span>
  );
}
