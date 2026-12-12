import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client.js';
import CampaignCard from '../components/CampaignCard.jsx';
import Reel from '../components/Reel.jsx';
import Reveal from '../components/Reveal.jsx';
import CountUp from '../components/CountUp.jsx';
import Icon from '../components/Icon.jsx';
import { CardGridSkeleton, StatSkeleton } from '../components/Skeleton.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { ordinalPrize } from '../lib/format.js';

const HOW_IT_WORKS = [
  { icon: 'search', title: 'Pick a draw', text: 'Browse open campaigns and check the prizes, ticket price and closing time.' },
  { icon: 'wallet', title: 'Pay securely', text: 'Send money by bank transfer, Easypaisa or JazzCash and enter your transaction ID.' },
  { icon: 'ticket', title: 'Get your tickets', text: 'Once your payment is verified you receive unique ticket numbers and a printable slip.' },
  { icon: 'radio', title: 'Watch it live', text: 'Join the live room, watch the numbers land on the winners, then verify the result.' },
];

const FEATURES = [
  { icon: 'fingerprint', title: 'Provably fair', text: 'A cryptographic commitment is published before sales open, so the outcome cannot be changed afterwards.' },
  { icon: 'radio', title: 'Live draw rooms', text: 'Ticket holders watch every winning number appear in real time, together.' },
  { icon: 'wallet', title: 'Local payments', text: 'Pay with bank transfer, Easypaisa or JazzCash. Every payment is checked by a person.' },
  { icon: 'globe', title: 'Your currency', text: 'Browse prices in the currency you prefer, using exchange rates the admin maintains.' },
  { icon: 'receipt', title: 'Printable slips', text: 'Every approved purchase comes with a payment slip you can print or save as a PDF.' },
  { icon: 'eye', title: 'Public verification', text: 'Anyone can re-run the draw in their own browser and confirm the winners.' },
];

const CHAIN = [
  { icon: 'lock', title: 'Commit', text: 'We publish the SHA-256 hash of a secret seed before any ticket is sold.' },
  { icon: 'ticket', title: 'Lock', text: 'Sales close, the ticket count freezes and public randomness is recorded.' },
  { icon: 'dice', title: 'Draw', text: 'Winners are computed from the seed and public randomness, then revealed live.' },
  { icon: 'shield', title: 'Reveal & verify', text: 'The seed is published. Your browser checks it matches the hash and recomputes the winners.' },
];

const FAQ = [
  {
    q: 'How do I pay for tickets?',
    a: 'Choose how many tickets you want, pick bank transfer, Easypaisa or JazzCash, and we show you the account to send money to. Enter your transaction ID afterwards. Once the payment is verified, your tickets are issued.',
  },
  {
    q: 'How do I know the draw is not rigged?',
    a: 'Before sales open, a secret seed is created and only its SHA-256 hash is published. After the draw the seed is revealed, so anyone can confirm it matches the hash and recompute the winners.',
  },
  {
    q: 'Who can watch the live draw?',
    a: 'Only people who hold at least one verified ticket for that draw. The server checks this, so it cannot be bypassed from the browser.',
  },
  {
    q: 'Can I see prices in my own currency?',
    a: 'Yes. Use the currency selector in the top bar. The amount you pay is locked in when you place your order.',
  },
  {
    q: 'What if my payment is rejected?',
    a: 'The reason is shown on your order page. If you think it is a mistake, contact us with your order reference and transaction ID.',
  },
];

/** Decorative draw preview for the hero. Purely visual: it does not show real tickets or winners. */
function HeroVisual() {
  const [digits, setDigits] = useState('0427');
  const [locked, setLocked] = useState(true);

  useEffect(() => {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let tick = 0;
    const timer = setInterval(() => {
      tick = (tick + 1) % 40;
      if (tick < 24) {
        setLocked(false);
        setDigits(String(Math.floor(Math.random() * 10000)).padStart(4, '0'));
      } else {
        setLocked(true);
      }
    }, 110);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="relative mx-auto w-full max-w-md animate-float" aria-hidden="true">
      <div className="absolute -inset-6 rounded-[2rem] bg-gradient-to-tr from-brand-500/40 via-indigo-500/20 to-sky-400/30 blur-3xl" />
      <div className="glass relative space-y-6 rounded-3xl p-6 sm:p-8">
        <div className="flex items-center justify-between">
          <span className="chip bg-rose-500/20 text-rose-300 ring-1 ring-inset ring-rose-400/30">
            <span className="mr-1.5 h-2 w-2 animate-pulse rounded-full bg-rose-400" />
            LIVE DRAW
          </span>
          <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">Grand prize</span>
        </div>

        <div className="text-center">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.25em] text-brand-200">Winning ticket</p>
          <Reel value={Number(digits)} digits={4} spinning={!locked} locked={locked} />
        </div>

        <ul className="space-y-2.5 text-sm">
          {['Seed committed before sales', 'Public randomness recorded', 'Verifiable by anyone'].map((t) => (
            <li key={t} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-slate-200">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
                <Icon name="check" size={14} strokeWidth={2.5} />
              </span>
              {t}
            </li>
          ))}
        </ul>
      </div>
      <span className="absolute -right-3 -top-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-300/40 bg-amber-400/15 text-amber-300 shadow-glowGold backdrop-blur">
        <Icon name="trophy" size={28} />
      </span>
    </div>
  );
}

function SectionHeading({ eyebrow, title, children, action }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <span className="eyebrow mb-3">{eyebrow}</span>}
        <h2 className="section-title">{title}</h2>
        {children && <p className="section-sub">{children}</p>}
      </div>
      {action}
    </div>
  );
}

function PrizeCard({ prize, campaign }) {
  const grand = prize.tier === 1;
  return (
    <Link
      to={`/campaigns/${campaign.id}`}
      className={`card card-hover group relative flex flex-col overflow-hidden ${grand ? 'border-amber-400/30' : ''}`}
    >
      <div className="relative flex h-40 items-center justify-center overflow-hidden bg-gradient-to-br from-brand-700/50 via-indigo-900/40 to-sky-700/20">
        {prize.imageUrl ? (
          <img
            src={prize.imageUrl}
            alt={prize.name}
            loading="lazy"
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
          />
        ) : (
          <Icon
            name={grand ? 'trophy' : prize.tier === 2 ? 'crown' : 'gift'}
            size={56}
            strokeWidth={1.2}
            className={grand ? 'text-amber-300' : 'text-brand-200'}
          />
        )}
        <span
          className={`chip absolute left-3 top-3 backdrop-blur ${
            grand
              ? 'bg-amber-400/90 text-slate-900'
              : 'border border-white/15 bg-slate-950/70 text-slate-100'
          }`}
        >
          {ordinalPrize(prize.tier)}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-1 p-5">
        <h3 className="font-bold leading-snug text-white">{prize.name}</h3>
        <p className="truncate text-xs text-slate-400">{campaign.title}</p>
        {prize.quantity > 1 && <p className="mt-1 text-xs font-semibold text-brand-200">{prize.quantity} winners</p>}
      </div>
    </Link>
  );
}

export default function Home() {
  const { user } = useAuth();
  const [campaigns, setCampaigns] = useState(null);

  useEffect(() => {
    api
      .get('/campaigns')
      .then((res) => setCampaigns(res.data.campaigns))
      .catch(() => setCampaigns([]));
  }, []);

  const list = campaigns || [];
  const onSale = list.filter((c) => c.status === 'active');
  const live = list.filter((c) => c.status === 'live');
  const completed = list.filter((c) => c.status === 'completed');
  const ticketsSold = list.reduce((sum, c) => sum + (c.ticketsSold || 0), 0);
  const prizesAwarded = completed.reduce((sum, c) => sum + (c.totalWinners || 0), 0);
  const featured = [...live, ...onSale, ...list.filter((c) => c.status === 'sales_closed')].slice(0, 3);

  // Real prizes from the draws people can still enter or watch, best prizes first.
  const showcase = useMemo(
    () =>
      featured
        .flatMap((c) => [...(c.prizes || [])].sort((a, b) => a.tier - b.tier).map((p) => ({ prize: p, campaign: c })))
        .sort((a, b) => a.prize.tier - b.prize.tier)
        .slice(0, 4),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [campaigns]
  );

  const stats = [
    { icon: 'ticket', label: 'Draws on sale', value: onSale.length },
    { icon: 'radio', label: 'Live right now', value: live.length },
    { icon: 'users', label: 'Tickets sold', value: ticketsSold },
    { icon: 'trophy', label: 'Prizes awarded', value: prizesAwarded },
  ];

  return (
    <div className="space-y-24 pb-8 sm:space-y-28">
      {/* ---------------------------------------------------------------- Hero */}
      <section className="relative">
        <div className="container-page grid items-center gap-14 pb-4 pt-10 sm:pt-16 lg:grid-cols-[1.1fr_1fr]">
          <div>
            <span className="eyebrow">
              <Icon name="sparkles" size={14} />
              Provably fair lucky draws
            </span>
            <h1 className="mt-6 text-4xl font-black leading-[1.05] sm:text-5xl lg:text-6xl">
              Win big. <span className="gradient-text">Verify</span> every draw yourself.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              Every draw is locked with a cryptographic commitment before tickets go on sale. After the draw, the secret
              is revealed so anyone can prove the winners were never rigged.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/draws" className="btn-primary px-6 py-3.5 text-base">
                Explore Lucky Draws
                <Icon name="arrowRight" size={18} />
              </Link>
              <a href="#how-it-works" className="btn-ghost px-6 py-3.5 text-base">
                How It Works
              </a>
            </div>
            {!user && (
              <p className="mt-5 text-sm text-slate-400">
                New here?{' '}
                <Link to="/register" className="font-semibold text-brand-300 hover:underline">
                  Create a free account
                </Link>
              </p>
            )}
            <ul className="mt-10 flex flex-wrap gap-x-6 gap-y-3 text-sm text-slate-400">
              {[
                ['lock', 'Seed locked before sales'],
                ['shield', 'Payments verified'],
                ['eye', 'Public verification'],
              ].map(([icon, text]) => (
                <li key={text} className="inline-flex items-center gap-2">
                  <Icon name={icon} size={16} className="text-brand-300" />
                  {text}
                </li>
              ))}
            </ul>
          </div>

          <HeroVisual />
        </div>
      </section>

      {/* ---------------------------------------------------------------- Stats */}
      <section className="container-page">
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {!campaigns && stats.map((s) => <StatSkeleton key={s.label} />)}
          {campaigns &&
            stats.map((s, i) => (
              <Reveal key={s.label} delay={i * 70} className="card p-5">
                <div className="flex items-center gap-3">
                  <span className="icon-tile h-10 w-10">
                    <Icon name={s.icon} size={20} />
                  </span>
                  <div className="min-w-0">
                    <div className="font-display text-2xl font-black text-white sm:text-3xl">
                      <CountUp value={s.value} />
                    </div>
                    <div className="truncate text-xs uppercase tracking-wide text-slate-400">{s.label}</div>
                  </div>
                </div>
              </Reveal>
            ))}
        </div>
      </section>

      {/* ---------------------------------------------------------------- Featured */}
      <section className="container-page">
        <SectionHeading
          eyebrow="Featured"
          title="Featured lucky draws"
          action={
            <Link to="/draws" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-300 hover:text-brand-200">
              See all draws <Icon name="arrowRight" size={16} />
            </Link>
          }
        >
          Open campaigns you can enter right now, or watch live.
        </SectionHeading>
        {!campaigns && <CardGridSkeleton count={3} />}
        {campaigns && featured.length === 0 && (
          <div className="card p-10 text-center">
            <Icon name="ticket" size={36} className="mx-auto text-brand-300" />
            <p className="mt-3 text-slate-400">No draws are open right now. Check back soon!</p>
          </div>
        )}
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {featured.map((c, i) => (
            <Reveal key={c.id} delay={i * 90}>
              <CampaignCard campaign={c} />
            </Reveal>
          ))}
        </div>
      </section>

      {/* ---------------------------------------------------------------- Prizes */}
      {showcase.length > 0 && (
        <section className="container-page">
          <SectionHeading eyebrow="Prizes" title="What you could win">
            The top prizes from the draws that are open or live right now.
          </SectionHeading>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {showcase.map(({ prize, campaign }, i) => (
              <Reveal key={`${campaign.id}-${prize.id || prize.tier}-${i}`} delay={i * 80}>
                <PrizeCard prize={prize} campaign={campaign} />
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {/* ---------------------------------------------------------------- How it works */}
      <section id="how-it-works" className="container-page scroll-mt-24">
        <SectionHeading eyebrow="How it works" title="From ticket to winner in four steps">
          Simple for players, transparent for everyone.
        </SectionHeading>
        <ol className="relative grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {HOW_IT_WORKS.map((s, i) => (
            <Reveal as="li" key={s.title} delay={i * 90} className="card relative space-y-3 p-6">
              <div className="flex items-center justify-between">
                <span className="icon-tile">
                  <Icon name={s.icon} size={22} />
                </span>
                <span className="font-display text-4xl font-black text-white/10">{String(i + 1).padStart(2, '0')}</span>
              </div>
              <h3 className="font-bold text-white">{s.title}</h3>
              <p className="text-sm leading-relaxed text-slate-400">{s.text}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      {/* ---------------------------------------------------------------- Why choose us */}
      <section className="container-page">
        <SectionHeading eyebrow="Why Markhor" title="Built so you never have to take our word for it">
          A draw platform designed around proof, not promises.
        </SectionHeading>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <Reveal key={f.title} delay={(i % 3) * 80} className="card card-hover space-y-3 p-6">
              <span className="icon-tile">
                <Icon name={f.icon} size={22} />
              </span>
              <h3 className="font-bold text-white">{f.title}</h3>
              <p className="text-sm leading-relaxed text-slate-400">{f.text}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ---------------------------------------------------------------- Trust & transparency */}
      <section className="container-page">
        <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-brand-800/40 via-slate-900/60 to-sky-900/30 p-6 sm:p-10 lg:p-14">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-500/25 blur-3xl" />
          <div className="relative grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:items-center">
            <div>
              <span className="eyebrow">
                <Icon name="shield" size={14} />
                Trust &amp; transparency
              </span>
              <h2 className="section-title mt-5">The result is proven, not promised</h2>
              <p className="mt-4 text-slate-300">
                The winners are computed from a secret we commit to in advance and randomness we cannot control. When
                the draw ends we reveal the secret, and you can check every step yourself.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link to="/verify" className="btn-primary">
                  <Icon name="shield" size={18} />
                  Verify a draw
                </Link>
                <Link to="/about" className="btn-ghost">
                  Learn more
                </Link>
              </div>
            </div>

            <ol className="space-y-3">
              {CHAIN.map((c, i) => (
                <Reveal as="li" key={c.title} delay={i * 90} className="glass flex gap-4 p-4">
                  <span className="icon-tile">
                    <Icon name={c.icon} size={20} />
                  </span>
                  <div>
                    <div className="font-bold text-white">
                      <span className="mr-2 text-brand-300">{i + 1}.</span>
                      {c.title}
                    </div>
                    <p className="text-sm text-slate-400">{c.text}</p>
                  </div>
                </Reveal>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- FAQ */}
      <section className="container-page max-w-3xl">
        <SectionHeading eyebrow="FAQ" title="Frequently asked questions" />
        <div className="space-y-3">
          {FAQ.map((f) => (
            <details key={f.q} className="card group overflow-hidden transition open:border-brand-400/30">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 font-semibold text-white marker:content-none [&::-webkit-details-marker]:hidden">
                {f.q}
                <Icon
                  name="chevronDown"
                  size={20}
                  className="text-brand-300 transition-transform duration-300 group-open:rotate-180"
                />
              </summary>
              <p className="animate-fadeIn px-5 pb-5 text-sm leading-relaxed text-slate-400">{f.a}</p>
            </details>
          ))}
        </div>
        <p className="mt-6 text-center text-sm text-slate-400">
          More answers on the{' '}
          <Link to="/about#faq" className="font-semibold text-brand-300 hover:underline">
            About page
          </Link>
          .
        </p>
      </section>

      {/* ---------------------------------------------------------------- Final CTA */}
      <section className="container-page">
        <div className="relative overflow-hidden rounded-3xl border border-brand-400/30 bg-gradient-to-r from-brand-700/60 via-indigo-700/40 to-sky-700/40 p-8 text-center sm:p-14">
          <div className="pointer-events-none absolute left-1/2 top-0 h-48 w-96 -translate-x-1/2 rounded-full bg-white/10 blur-3xl" />
          <h2 className="section-title relative">Ready to try your luck?</h2>
          <p className="relative mx-auto mt-3 max-w-xl text-slate-200">
            Pick a draw, grab a ticket and watch the result unfold live, with proof you can check yourself.
          </p>
          <div className="relative mt-7 flex flex-wrap justify-center gap-3">
            <Link to="/draws" className="btn bg-white px-6 py-3.5 text-base text-slate-900 hover:bg-slate-100">
              Explore Lucky Draws
              <Icon name="arrowRight" size={18} />
            </Link>
            <Link to="/verify" className="btn-ghost px-6 py-3.5 text-base">
              Verify a draw
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
