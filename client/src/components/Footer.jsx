import { Link } from 'react-router-dom';

const col = 'space-y-2 text-sm text-slate-400';
const link = 'hover:text-amber-300';

export default function Footer() {
  return (
    <footer className="mt-12 border-t border-slate-800/80 bg-slate-950/60">
      <div className="container-page grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <img src="/markhor-logo.svg" alt="" className="h-9 w-9 rounded-lg" />
            <span className="text-lg font-black uppercase tracking-wider text-amber-300">Markhor</span>
          </div>
          <p className="max-w-xs text-sm text-slate-400">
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
      <div className="border-t border-slate-800/80 py-4 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} Markhor LuckDraw. Demo checkout only: no real payments are processed.
      </div>
    </footer>
  );
}
