import Icon from './Icon.jsx';

export default function Spinner({ label = 'Loading...' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-24 text-slate-400" role="status" aria-live="polite">
      <div className="relative h-12 w-12">
        <div className="absolute inset-0 rounded-full border-2 border-slate-800" />
        <div className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-brand-400 border-r-sky-400" />
        <div className="absolute inset-3 rounded-full bg-brand-500/30 blur-md" />
      </div>
      <p className="text-sm">{label}</p>
    </div>
  );
}

export function ErrorBox({ message, children }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
    >
      <Icon name="alert" size={18} className="mt-0.5 text-rose-300" />
      <div className="min-w-0 flex-1">
        {message}
        {children}
      </div>
    </div>
  );
}

export function SuccessBox({ message }) {
  if (!message) return null;
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200"
    >
      <Icon name="check" size={18} className="mt-0.5 text-emerald-300" />
      <div className="min-w-0 flex-1">{message}</div>
    </div>
  );
}
