import { Link } from 'react-router-dom';
import Icon from './Icon.jsx';

const col = 'space-y-2.5 text-sm text-slate-400';
const link = 'transition hover:text-white';

const TRUST = [
  { icon: 'lock', text: 'Seed committed before sales' },
  { icon: 'shield', text: 'Payments verified manually' },
  { icon: 'eye', text: 'Public result verification' },
];

export default function Footer() {
  return (
    <footer className="relative mt-20 border-t border-white/10 bg-slate-950/70 backdrop-blur-xl">
      <div className="pointer-events-none absolute inset-x-0 -top-px h-px bg-gradient-to-r from-transparent via-brand-400/60 to-transparent" />

      <div className="container-page py-10">
        <ul className="mb-10 grid gap-3 sm:grid-cols-3">
          {TRUST.map((t) => (
            <li key={t.text} className="glass flex items-center gap-3 px-4 py-3 text-sm text-slate-300">
              <span className="icon-tile h-9 w-9">
                <Icon name={t.icon} size={18} />
              </span>
              {t.text}
            </li>
          ))}
        </ul>

        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <img src="/markhor-logo.svg" alt="" className="h-9 w-9 rounded-lg" />
              <span className="gradient-text font-display text-lg font-extrabold uppercase tracking-wider">Markhor</span>
            </div>
            <p className="max-w-xs text-sm leading-relaxed text-slate-400">
              A provably fair lucky draw platform. Every draw is committed in advance and can be verified by anyone.
            </p>
          </div>

          <div>
            <h3 className="label">Explore</h3>
            <ul className={col}>
              <li><Link className={link} to="/">Home</Link></li>
              <li><Link className={link} to="/draws">Lucky draws</Link></li>
              <li><Link className={link} to="/verify">Verify a draw</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="label">Company</h3>
            <ul className={col}>
              <li><Link className={link} to="/about">About us</Link></li>
              <li><Link className={link} to="/about#how-it-works">How it works</Link></li>
              <li><Link className={link} to="/about#faq">FAQ</Link></li>
              <li><Link className={link} to="/contact">Contact</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="label">Account</h3>
            <ul className={col}>
              <li><Link className={link} to="/login">Log in</Link></li>
              <li><Link className={link} to="/register">Create account</Link></li>
              <li><Link className={link} to="/my-tickets">My tickets</Link></li>
            </ul>
          </div>
        </div>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} Markhor LuckDraw. Payments are verified manually before tickets are issued.
      </div>
    </footer>
  );
}
