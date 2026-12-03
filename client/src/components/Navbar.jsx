import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

const desktopLink = ({ isActive }) =>
  `rounded-lg px-3 py-2 text-sm font-medium transition ${
    isActive ? 'bg-slate-800 text-white' : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
  }`;

const mobileLink = ({ isActive }) =>
  `block rounded-lg px-3 py-2.5 text-base font-medium ${
    isActive ? 'bg-slate-800 text-white' : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
  }`;

const PUBLIC_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/draws', label: 'Draws' },
  { to: '/verify', label: 'Verify' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
];

function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="Markhor LuckDraw home">
      <img src="/markhor-logo.svg" alt="Markhor logo" className="h-10 w-10 rounded-xl shadow-glow" />
      <span className="flex flex-col leading-none">
        <span className="bg-gradient-to-r from-amber-200 to-amber-400 bg-clip-text text-xl font-black uppercase tracking-wider text-transparent">
          Markhor
        </span>
        <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.35em] text-slate-400">LuckDraw</span>
      </span>
    </Link>
  );
}

export default function Navbar() {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  // Close the mobile menu whenever the route changes.
  useEffect(() => setOpen(false), [location.pathname]);

  const links = [
    ...PUBLIC_LINKS,
    ...(user ? [{ to: '/my-tickets', label: 'My tickets' }] : []),
    ...(isAdmin ? [{ to: '/admin', label: 'Admin', admin: true }] : []),
  ];

  const handleLogout = () => {
    logout();
    setOpen(false);
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur">
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <Brand />

        {/* Desktop navigation */}
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.end} className={desktopLink}>
              {l.admin ? <span className="text-amber-300">{l.label}</span> : l.label}
            </NavLink>
          ))}
        </nav>

        {/* Desktop account area */}
        <div className="hidden items-center gap-2 lg:flex">
          {user ? (
            <>
              <span className="max-w-[10rem] truncate text-sm text-slate-300" title={user.email}>
                {user.name}
              </span>
              <button className="btn-ghost" onClick={handleLogout}>
                Log out
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn-ghost">
                Log in
              </Link>
              <Link to="/register" className="btn-primary">
                Sign up
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          className="rounded-lg border border-slate-700 p-2 text-slate-200 hover:bg-slate-800 lg:hidden"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
      </div>

      {/* Mobile panel */}
      {open && (
        <div className="border-t border-slate-800 bg-slate-950 lg:hidden">
          <nav className="container-page space-y-1 py-3" aria-label="Mobile navigation">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className={mobileLink}>
                {l.admin ? <span className="text-amber-300">{l.label}</span> : l.label}
              </NavLink>
            ))}
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-800 pt-3">
              {user ? (
                <>
                  <span className="mr-auto truncate text-sm text-slate-400">Signed in as {user.name}</span>
                  <button className="btn-ghost" onClick={handleLogout}>
                    Log out
                  </button>
                </>
              ) : (
                <>
                  <Link to="/login" className="btn-ghost flex-1">
                    Log in
                  </Link>
                  <Link to="/register" className="btn-primary flex-1">
                    Sign up
                  </Link>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
