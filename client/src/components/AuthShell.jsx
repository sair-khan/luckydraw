import Icon from './Icon.jsx';

const POINTS = [
  { icon: 'lock', title: 'Locked before sales', text: 'Every draw is committed with a SHA-256 fingerprint before the first ticket is sold.' },
  { icon: 'radio', title: 'Live and shared', text: 'Ticket holders watch the winning numbers land together, in real time.' },
  { icon: 'shield', title: 'Verify it yourself', text: 'After the draw, your own browser can recompute and confirm every winner.' },
];

/**
 * Layout shared by Login, Register and the OTP step. `children` is the form card.
 * With `aside={false}` the marketing panel is hidden and only the form is shown, centred.
 */
export default function AuthShell({ children, aside = true }) {
  if (!aside) {
    return <div className="container-page flex justify-center py-10 sm:py-16">{children}</div>;
  }
  return (
    <div className="container-page grid items-center gap-10 py-10 sm:py-16 lg:grid-cols-[1fr_28rem] lg:gap-16">
      <aside className="relative hidden overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-brand-700/40 via-indigo-900/30 to-sky-700/20 p-10 lg:block">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-brand-400/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-10 h-64 w-64 rounded-full bg-sky-400/20 blur-3xl" />
        <div className="relative">
          <span className="eyebrow">
            <Icon name="sparkles" size={14} />
            Provably fair draws
          </span>
          <h2 className="mt-5 text-4xl font-black leading-tight">
            Play with <span className="gradient-text">confidence</span>, win with proof.
          </h2>
          <p className="mt-4 max-w-md text-slate-300">
            Join a platform where the result is never a matter of trust. Every draw can be audited by anyone, after the
            fact.
          </p>
          <ul className="mt-8 space-y-5">
            {POINTS.map((p) => (
              <li key={p.title} className="flex gap-4">
                <span className="icon-tile">
                  <Icon name={p.icon} size={20} />
                </span>
                <div>
                  <div className="font-bold text-white">{p.title}</div>
                  <p className="text-sm text-slate-400">{p.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <div className="flex justify-center lg:justify-end">{children}</div>
    </div>
  );
}

/** Heading block used at the top of each auth card. */
export function AuthHeading({ icon = 'user', title, children }) {
  return (
    <div className="space-y-3">
      <span className="icon-tile h-12 w-12 rounded-2xl">
        <Icon name={icon} size={24} />
      </span>
      <div>
        <h1 className="text-2xl font-extrabold">{title}</h1>
        <p className="mt-1 text-sm text-slate-400">{children}</p>
      </div>
    </div>
  );
}
