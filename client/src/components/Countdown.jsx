import { useEffect, useState } from 'react';

export function useCountdown(target) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const diff = Math.max(0, new Date(target).getTime() - now);
  const total = Math.floor(diff / 1000);
  return {
    done: diff <= 0,
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

const pad = (n) => String(n).padStart(2, '0');

/** Compact one-line countdown, e.g. "1d 04h 12m 09s". */
export function CountdownText({ to }) {
  const c = useCountdown(to);
  if (c.done) return <span>Ended</span>;
  return (
    <span className="tabular-nums">
      {c.days > 0 && `${c.days}d `}
      {pad(c.hours)}h {pad(c.minutes)}m {pad(c.seconds)}s
    </span>
  );
}

/** Big boxed countdown for the campaign page. */
export default function Countdown({ to }) {
  const c = useCountdown(to);
  const parts = [
    ['Days', c.days],
    ['Hours', c.hours],
    ['Min', c.minutes],
    ['Sec', c.seconds],
  ];
  return (
    <div className="grid grid-cols-4 gap-2">
      {parts.map(([label, value]) => (
        <div key={label} className="rounded-xl border border-slate-800 bg-slate-950/60 py-3 text-center">
          <div className="text-2xl font-black tabular-nums text-white sm:text-3xl">{pad(value)}</div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</div>
        </div>
      ))}
    </div>
  );
}
