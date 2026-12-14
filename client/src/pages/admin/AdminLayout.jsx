import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import api from '../../api/client.js';
import Icon from '../../components/Icon.jsx';
import Spinner from '../../components/Spinner.jsx';

// Download every admin page in the background once the panel opens, so moving between
// pages is instant instead of waiting for each page to download on first click.
const preloadAdminPages = () => {
  import('./AdminDashboard.jsx');
  import('./AdminOrders.jsx');
  import('./AdminPaymentMethods.jsx');
  import('./AdminPaymentRecords.jsx');
  import('./AdminUsers.jsx');
  import('./AdminTickets.jsx');
  import('./AdminDraws.jsx');
  import('./AdminMessages.jsx');
  import('./AdminSettings.jsx');
  import('./AdminCampaignForm.jsx');
  import('./AdminCampaignManage.jsx');
};

const ITEMS = [
  { to: '/admin', label: 'Dashboard', icon: 'dashboard', end: true },
  { to: '/admin/orders', label: 'Payments', icon: 'card', badge: 'orders' },
  { to: '/admin/payment-methods', label: 'Payment accounts', icon: 'bank' },
  { to: '/admin/payment-records', label: 'Test payments', icon: 'receipt' },
  { to: '/admin/users', label: 'Users', icon: 'users' },
  { to: '/admin/tickets', label: 'Tickets', icon: 'ticket' },
  { to: '/admin/draws', label: 'Draws', icon: 'trophy' },
  { to: '/admin/messages', label: 'Messages', icon: 'mail', badge: 'messages' },
  { to: '/admin/settings', label: 'Settings', icon: 'sliders' },
];

const itemClass = ({ isActive }) =>
  `flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold transition lg:gap-2.5 lg:py-2.5 ${
    isActive
      ? 'bg-brand-500/15 text-white ring-1 ring-inset ring-brand-400/40 shadow-[0_0_24px_-10px_rgba(139,92,246,0.9)]'
      : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
  }`;

/** Short two-note chime. Browsers may block sound until the admin has clicked once on the page; that is fine. */
function chime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [660, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + i * 0.18 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.18 + 0.16);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.18);
      osc.stop(ctx.currentTime + i * 0.18 + 0.18);
    });
    setTimeout(() => ctx.close().catch(() => {}), 800);
  } catch {
    /* no sound, no problem */
  }
}

export default function AdminLayout() {
  const [counts, setCounts] = useState({ orders: 0, messages: 0 });
  const [toast, setToast] = useState(null);
  const prev = useRef(null);
  const { pathname } = useLocation();

  // Every admin page opens at the very top. 'instant' skips the site's smooth-scroll animation.
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);

  useEffect(() => {
    const t = setTimeout(preloadAdminPages, 0);
    return () => clearTimeout(t);
  }, []);

  // Badge counts (payments awaiting approval, unread messages), checked every 6 seconds while the tab is open.
  // When a count goes up we show a pop-up, play a chime and tell the open page to refresh its list.
  useEffect(() => {
    let cancelled = false;
    const load = () => {
      if (document.hidden) return Promise.resolve();
      return api
        .get('/admin/system')
        .then((res) => {
          if (cancelled) return;
          const next = { orders: res.data.orders.awaitingApproval, messages: res.data.messages.new };
          setCounts(next);
          const before = prev.current;
          prev.current = next;
          if (!before) return;
          if (next.messages > before.messages) {
            setToast({ text: 'New message received', to: '/admin/messages' });
            chime();
            window.dispatchEvent(new Event('admin-new-data'));
          } else if (next.orders > before.orders) {
            setToast({ text: 'New payment waiting for approval', to: '/admin/orders' });
            chime();
            window.dispatchEvent(new Event('admin-new-data'));
          }
        })
        .catch(() => {});
    };
    load();
    const timer = setInterval(load, 6000);
    const onVisible = () => !document.hidden && load();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('admin-counts-changed', load);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('admin-counts-changed', load);
    };
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <div className="container-page flex flex-col gap-4 py-4 sm:py-6 lg:flex-row lg:gap-6 lg:py-8">
      {toast && (
        <Link
          to={toast.to}
          onClick={() => setToast(null)}
          role="status"
          className="fixed right-4 top-20 z-50 flex items-center gap-3 rounded-2xl border border-brand-400/40 bg-slate-900/95 px-4 py-3 text-sm font-semibold text-white shadow-soft backdrop-blur-xl"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-500">
            <Icon name="mail" size={16} />
          </span>
          {toast.text}
        </Link>
      )}
      {/* Phones/tablets: a scrollable tab bar that stays under the site header. Desktop: side menu. */}
      <aside className="sticky top-16 z-30 -mx-4 sm:-mx-6 lg:static lg:mx-0 lg:w-60 lg:shrink-0">
        <div className="border-y border-white/10 bg-slate-950/85 p-2 backdrop-blur-xl lg:card lg:sticky lg:top-24 lg:border lg:p-3">
          <div className="mb-2 hidden px-3 pt-2 text-xs font-bold uppercase tracking-widest text-slate-500 lg:block">
            Admin panel
          </div>
          <nav
            className="flex gap-1 overflow-x-auto px-2 pb-1 [scrollbar-width:none] lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0 [&::-webkit-scrollbar]:hidden"
            aria-label="Admin navigation"
          >
            {ITEMS.map((i) => (
              <NavLink key={i.to} to={i.to} end={i.end} className={itemClass}>
                <Icon name={i.icon} size={18} />
                <span className="lg:flex-1">{i.label}</span>
                {i.badge && counts[i.badge] > 0 && (
                  <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white">
                    {counts[i.badge]}
                  </span>
                )}
              </NavLink>
            ))}
            <Link
              to="/admin/campaigns/new"
              className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-aurora-gradient px-3 py-2 text-sm font-semibold text-white lg:hidden"
            >
              <Icon name="plus" size={18} />
              New campaign
            </Link>
          </nav>
          <Link to="/admin/campaigns/new" className="btn-gold mt-3 hidden w-full lg:flex">
            <Icon name="plus" size={18} />
            New campaign
          </Link>
        </div>
      </aside>

      <div className="admin-shell min-w-0 flex-1">
        {/* Own Suspense: only this area shows the loader, so the side menu stays put and the page height never collapses. */}
        <Suspense fallback={<Spinner label="Loading..." />}>
          <Outlet />
        </Suspense>
      </div>
    </div>
  );
}
