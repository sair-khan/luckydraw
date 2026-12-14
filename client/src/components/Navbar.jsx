import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import CurrencySelect from './CurrencySelect.jsx';
import Icon from './Icon.jsx';
import ThemeToggle from './ThemeToggle.jsx';

const iconButton = 'group relative flex h-10 w-10 items-center justify-center rounded-xl transition';

const desktopLink = ({ isActive }) =>
  `${iconButton} ${
    isActive
      ? 'bg-brand-500/15 text-white after:absolute after:inset-x-2.5 after:-bottom-0.5 after:h-0.5 after:rounded-full after:bg-aurora-gradient'
      : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
  }`;

const mobileLink = ({ isActive }) =>
  `flex items-center justify-between rounded-xl px-4 py-3 text-base font-semibold transition ${
    isActive ? 'bg-brand-500/15 text-white ring-1 ring-inset ring-brand-400/30' : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
  }`;

const PUBLIC_LINKS = [
  { to: '/', label: 'Home', icon: 'home', end: true },
  { to: '/draws', label: 'Draws', icon: 'gift' },
  { to: '/verify', label: 'Verify', icon: 'shield' },
  { to: '/about', label: 'About', icon: 'info' },
  { to: '/contact', label: 'Contact', icon: 'mail' },
];

/** Name shown under an icon on mouse hover or keyboard focus. */
function Tooltip({ text }) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-full z-50 mt-2 -translate-x-1/2 whitespace-nowrap rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white opacity-0 shadow-soft transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
    >
      {text}
    </span>
  );
}

function Brand() {
  return (
    <Link to="/" className="group flex items-center gap-2.5" aria-label="Markhor LuckDraw home">
      <img
        src="/markhor-logo.svg"
        alt="Markhor logo"
        className="h-10 w-10 rounded-xl shadow-glow transition group-hover:scale-105"
      />
      <span className="flex flex-col leading-none">
        <span className="gradient-text font-display text-xl font-extrabold uppercase tracking-wider">Markhor</span>
        <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.35em] text-slate-400">LuckyDraw</span>
      </span>
    </Link>
  );
}

export default function Navbar() {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // Close the mobile menu whenever the route changes.
  useEffect(() => setOpen(false), [location.pathname]);

  // Frosted bar gets a shadow once the page is scrolled.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Mobile drawer: Escape closes it, and the page behind it does not scroll.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const links = [
    ...PUBLIC_LINKS,
    ...(user ? [{ to: '/my-tickets', label: 'My tickets', icon: 'ticket' }] : []),
    ...(isAdmin ? [{ to: '/admin', label: 'Admin dashboard', icon: 'dashboard', admin: true }] : []),
  ];

  const scrollToTop = () => window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });

  // Any link in the header (logo, menu items, Log in, Sign up) opens its page at the top,
  // even when you are already on that page.
  const handleHeaderClick = (e) => {
    if (!e.target.closest('a')) return;
    setOpen(false);
    scrollToTop();
  };

  const handleLogout = () => {
    logout();
    setOpen(false);
    navigate('/');
    scrollToTop();
  };

  return (
    <header
      onClick={handleHeaderClick}
      className={`sticky top-0 z-40 border-b transition-all duration-300 ${
        scrolled
          ? 'border-white/10 bg-slate-950/80 shadow-[0_10px_30px_-18px_rgba(0,0,0,0.9)] backdrop-blur-xl'
          : 'border-transparent bg-slate-950/40 backdrop-blur-md'
      }`}
    >
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <Brand />

        {/* Desktop navigation */}
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={desktopLink} aria-label={l.label}>
              <Icon name={l.icon} size={20} className={l.admin ? 'text-amber-300' : ''} />
              <Tooltip text={l.label} />
            </NavLink>
          ))}
        </nav>

        {/* Desktop account area */}
        <div className="hidden items-center gap-2 lg:flex">
          <ThemeToggle />
          <CurrencySelect />
          {user ? (
            <>
              <span
                className="flex max-w-[11rem] items-center gap-2 truncate rounded-full border border-white/10 bg-white/[0.04] py-1 pl-1 pr-3 text-sm text-slate-200"
                title={user.email}
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-aurora-gradient text-xs font-bold text-white">
                  {(user.name || '?').trim().charAt(0).toUpperCase()}
                </span>
                <span className="truncate">{user.name}</span>
              </span>
              <button type="button" className={`btn-ghost ${iconButton} p-0`} onClick={handleLogout} aria-label="Log out">
                <Icon name="logout" size={20} />
                <Tooltip text="Log out" />
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className={`btn-ghost ${iconButton} p-0`} aria-label="Log in">
                <Icon name="login" size={20} />
                <Tooltip text="Log in" />
              </Link>
              <Link to="/register" className={`btn-primary ${iconButton} p-0`} aria-label="Sign up">
                <Icon name="userPlus" size={20} />
                <Tooltip text="Sign up" />
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-slate-200 transition hover:bg-white/[0.1] lg:hidden"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen((v) => !v)}
        >
          <Icon name={open ? 'x' : 'menu'} size={22} />
        </button>
      </div>

      {/* Mobile drawer */}
      {open && (
        <div className="lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            tabIndex={-1}
            className="absolute inset-x-0 top-full z-30 h-screen animate-fadeIn bg-slate-950/70 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          />
          <div
            id="mobile-menu"
            className="absolute inset-x-0 top-full z-40 max-h-[calc(100vh-4rem)] animate-slideDown overflow-y-auto border-b border-white/10 bg-slate-950/95 shadow-soft backdrop-blur-xl"
          >
            <nav className="container-page space-y-1.5 py-4" aria-label="Mobile navigation">
              {links.map((l) => (
                <NavLink key={l.to} to={l.to} end={l.end} className={mobileLink}>
                  <span className={`flex items-center gap-3 ${l.admin ? 'text-amber-300' : ''}`}>
                    <Icon name={l.icon} size={20} />
                    {l.label}
                  </span>
                  <Icon name="arrowRight" size={16} className="text-slate-500" />
                </NavLink>
              ))}
              <div className="mt-4 space-y-3 border-t border-white/10 pt-4">
                <ThemeToggle withLabel />
                <CurrencySelect />
                {user ? (
                  <div className="flex items-center gap-3">
                    <span className="mr-auto truncate text-sm text-slate-400">
                      Signed in as <span className="text-slate-200">{user.name}</span>
                    </span>
                    <button className="btn-ghost" onClick={handleLogout}>
                      <Icon name="logout" size={16} />
                      Log out
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <Link to="/login" className="btn-ghost py-3">
                      <Icon name="login" size={18} />
                      Log in
                    </Link>
                    <Link to="/register" className="btn-primary py-3">
                      <Icon name="userPlus" size={18} />
                      Sign up
                    </Link>
                  </div>
                )}
              </div>
            </nav>
          </div>
        </div>
      )}
    </header>
  );
}
