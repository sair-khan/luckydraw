import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Icon from '../components/Icon.jsx';

const FAQ = [
  {
    q: 'How do I pay for tickets?',
    a: 'Choose the number of tickets, pick bank transfer, Easypaisa or JazzCash, and we show you the account to send money to. After you send it, enter your transaction ID. Once we verify the payment your tickets are issued and you can print a payment slip.',
  },
  {
    q: 'Can I see prices in my own currency?',
    a: 'Yes. Use the currency selector in the top bar. Prices are converted with the exchange rates we maintain, and the amount to pay is locked in when you place your order.',
  },
  {
    q: 'How do I know the draw is not rigged?',
    a: 'Before ticket sales open, the server creates a secret seed and publishes only its SHA-256 hash. After sales close, public randomness from outside our control (the drand beacon) is mixed in to pick the winners. When the draw ends we reveal the seed, so anyone can confirm it matches the hash and recompute the winners.',
  },
  {
    q: 'Who can watch the live draw?',
    a: 'Only people who hold at least one verified ticket for that draw. The check happens on our server, so it cannot be bypassed from the browser.',
  },
  {
    q: 'What if my payment is rejected?',
    a: 'You will see the reason on your order page. If you think it is a mistake, contact us with your order reference and transaction ID and we will look into it.',
  },
  {
    q: 'Is there a limit on tickets per person?',
    a: 'Each draw sets its own limit, shown on the draw page.',
  },
];

export default function About() {
  const { hash } = useLocation();

  // React Router does not scroll to #anchors by itself.
  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById(hash.slice(1));
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [hash]);

  return (
    <div className="container-page max-w-4xl space-y-14 py-10">
      <section className="flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
        <img src="/markhor-logo.svg" alt="Markhor" className="h-28 w-28 rounded-3xl shadow-glow" />
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300">About us</p>
          <h1 className="mt-1 text-4xl font-black">Markhor LuckDraw</h1>
          <p className="mt-3 text-slate-300">
            The markhor is a symbol of strength and sharp judgement. We built this platform around the same idea: a lucky
            draw you do not have to take on faith. Every draw is committed in advance, run in public and verifiable by
            anyone afterwards.
          </p>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          { icon: 'shield', title: 'Transparent', text: 'Winners are computed from public data and a pre-committed secret. No hidden switches.' },
          { icon: 'zap', title: 'Live', text: 'Ticket holders watch the numbers spin together in real time.' },
          { icon: 'receipt', title: 'Accountable', text: 'Every payment is verified and every purchase comes with a printable slip.' },
        ].map((v) => (
          <div key={v.title} className="card space-y-2 p-5">
            <span className="icon-tile">
              <Icon name={v.icon} size={22} />
            </span>
            <h3 className="font-bold">{v.title}</h3>
            <p className="text-sm text-slate-400">{v.text}</p>
          </div>
        ))}
      </section>

      <section id="how-it-works" className="scroll-mt-24 space-y-4">
        <h2 className="text-2xl font-extrabold">How it works</h2>
        <ol className="space-y-3">
          {[
            ['We commit', 'When a draw is created, the server generates a random secret (the ServerSeed) and publishes its SHA-256 hash (the ServerHash) on the draw page.'],
            ['You buy tickets', 'Place an order, send the payment, and submit your transaction ID. After verification each ticket gets a unique number tied to your account.'],
            ['Sales close', 'The number of tickets is frozen and public randomness from the drand beacon is recorded. We cannot know it in advance.'],
            ['Live draw', 'The winning ticket numbers are computed from the seed, the public randomness and the draw details, then revealed live, smallest prize first.'],
            ['You verify', 'The seed is revealed. The verification tool checks that SHA-256(seed) equals the published hash and recomputes every winner in your own browser.'],
          ].map(([title, text], i) => (
            <li key={title} className="card flex gap-4 p-5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-400 font-black text-slate-900">
                {i + 1}
              </span>
              <div>
                <h3 className="font-bold">{title}</h3>
                <p className="text-sm text-slate-400">{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section id="faq" className="scroll-mt-24 space-y-4">
        <h2 className="text-2xl font-extrabold">Frequently asked questions</h2>
        <div className="space-y-3">
          {FAQ.map((f) => (
            <details key={f.q} className="card group p-5">
              <summary className="cursor-pointer list-none font-semibold marker:content-none">
                <span className="mr-2 text-amber-300 group-open:rotate-90 inline-block transition">▸</span>
                {f.q}
              </summary>
              <p className="mt-3 text-sm text-slate-400">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="card flex flex-wrap items-center justify-between gap-4 p-8">
        <div>
          <h2 className="text-xl font-extrabold">Still have questions?</h2>
          <p className="text-sm text-slate-400">Our team is happy to help.</p>
        </div>
        <div className="flex gap-3">
          <Link to="/contact" className="btn-gold">
            Contact us
          </Link>
          <Link to="/draws" className="btn-ghost">
            Browse draws
          </Link>
        </div>
      </section>
    </div>
  );
}
