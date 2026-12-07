import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import api from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import Icon from './Icon.jsx';
import Spinner from './Spinner.jsx';
import { STATUS_META, dateTime, money } from '../lib/format.js';
import { FONT, MONO, downloadBlob, fairnessFacts, fileBase, fit, loadLogo, roundRect, wrapLines } from './WinnersShare.jsx';

/**
 * "Ticket slip" for every customer who holds at least one ticket in a draw.
 * It shows the holder's name, every ticket number, the order reference(s), the amount, the draw time and
 * the public proof that the draw is fair. The customer can look at it, save it as an image, share it or
 * print it / save it as a PDF.
 */

function buildSlip(group, holder, fairness) {
  const c = group.campaign;
  const tickets = group.tickets
    .filter((t) => t.paymentStatus !== 'refunded')
    .sort((a, b) => a.number - b.number);
  const orders = [...new Set(tickets.map((t) => t.orderId).filter(Boolean))];
  const total = tickets.reduce((sum, t) => sum + (Number(t.pricePaid) || 0), 0);
  const first = tickets.reduce((min, t) => (!min || new Date(t.createdAt) < new Date(min) ? t.createdAt : min), null);
  return {
    campaignId: c.id,
    title: c.title,
    holder,
    count: tickets.length,
    amount: money(total),
    closes: dateTime(c.endsAt),
    status: (STATUS_META[c.status] && STATUS_META[c.status].label) || c.status,
    orders,
    firstDate: first ? dateTime(first) : '-',
    wins: tickets.filter((t) => t.isWinner).length,
    tickets: tickets.map((t) => ({ code: t.code, isWinner: Boolean(t.isWinner) })),
    facts: fairnessFacts({ fairness }),
    issuedAt: dateTime(new Date()),
  };
}

const orderText = (orders) =>
  orders.length === 0 ? '-' : orders.length === 1 ? orders[0] : `${orders[0]} +${orders.length - 1} more`;

/* ------------------------------------------------------------------ PNG */

async function renderSlipPng(slip, origin) {
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      /* fonts are optional */
    }
  }
  const logo = await loadLogo();

  const W = 1080;
  const PAD = 64;
  const COLS = 5;
  const GAP = 10;
  const CHIP_H = 54;
  const chipW = (W - PAD * 2 - GAP * (COLS - 1)) / COLS;
  const TITLE_LH = 66;

  const measure = document.createElement('canvas').getContext('2d');
  measure.font = `800 54px ${FONT}`;
  const titleLines = wrapLines(measure, slip.title, W - PAD * 2, 3);

  const topH = 226 + titleLines.length * TITLE_LH + 18; // where the info card starts
  const INFO_H = 352;
  const bannerH = slip.wins > 0 ? 104 : 0;
  const gridRows = Math.max(1, Math.ceil(slip.tickets.length / COLS));
  const gridH = gridRows * (CHIP_H + GAP);
  const trustH = 176 + slip.facts.length * 58;
  const FOOT_H = 120;
  const H = topH + INFO_H + 28 + bannerH + 56 + gridH + 28 + trustH + FOOT_H;

  const draw = async (withLogo) => {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.textBaseline = 'top';

    // Background
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0b1030');
    bg.addColorStop(0.5, '#14123f');
    bg.addColorStop(1, '#080b1d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    const glowA = ctx.createRadialGradient(120, 80, 0, 120, 80, 520);
    glowA.addColorStop(0, 'rgba(124,58,237,0.55)');
    glowA.addColorStop(1, 'rgba(124,58,237,0)');
    ctx.fillStyle = glowA;
    ctx.fillRect(0, 0, W, 700);
    const glowB = ctx.createRadialGradient(W - 80, 260, 0, W - 80, 260, 460);
    glowB.addColorStop(0, 'rgba(56,189,248,0.30)');
    glowB.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = glowB;
    ctx.fillRect(0, 0, W, 760);

    // Brand
    if (withLogo && logo) {
      ctx.save();
      roundRect(ctx, PAD, 52, 88, 88, 20);
      ctx.clip();
      ctx.drawImage(logo, PAD, 52, 88, 88);
      ctx.restore();
    }
    const brandX = withLogo && logo ? PAD + 108 : PAD;
    ctx.fillStyle = '#c4b5fd';
    ctx.font = `800 40px ${FONT}`;
    ctx.fillText('MARKHOR', brandX, 62);
    ctx.fillStyle = '#8893bb';
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText('L U C K D R A W', brandX, 112);

    // Heading
    ctx.fillStyle = '#fbbf24';
    ctx.font = `800 26px ${FONT}`;
    ctx.fillText('TICKET SLIP', PAD, 180);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 54px ${FONT}`;
    titleLines.forEach((line, i) => ctx.fillText(line, PAD, 226 + i * TITLE_LH));

    // Info card
    roundRect(ctx, PAD, topH, W - PAD * 2, INFO_H, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.stroke();

    const colW = (W - PAD * 2 - 56) / 2;
    const cells = [
      ['TICKET HOLDER', slip.holder, false],
      ['TICKETS', String(slip.count), false],
      ['AMOUNT', slip.amount, false],
      ['DRAW CLOSES', slip.closes, false],
      ['DRAW STATUS', slip.status, false],
      ['FIRST PURCHASE', slip.firstDate, false],
      ['ORDER REFERENCE', orderText(slip.orders), true],
      ['SLIP ISSUED', slip.issuedAt, false],
    ];
    cells.forEach(([label, value, mono], i) => {
      const x = PAD + 28 + (i % 2) * colW;
      const y = topH + 28 + Math.floor(i / 2) * 80;
      ctx.fillStyle = '#8893bb';
      ctx.font = `700 17px ${FONT}`;
      ctx.fillText(label, x, y);
      ctx.fillStyle = '#ffffff';
      ctx.font = mono ? `700 23px ${MONO}` : `800 28px ${FONT}`;
      ctx.fillText(fit(ctx, value, colW - 16), x, y + 26);
    });

    // Winner banner
    let y = topH + INFO_H + 28;
    if (slip.wins > 0) {
      roundRect(ctx, PAD, y, W - PAD * 2, 84, 20);
      const gold = ctx.createLinearGradient(PAD, 0, W - PAD, 0);
      gold.addColorStop(0, '#fcd34d');
      gold.addColorStop(1, '#f59e0b');
      ctx.fillStyle = gold;
      ctx.fill();
      ctx.fillStyle = '#1c1917';
      ctx.font = `800 30px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`WINNER! ${slip.wins} of your tickets won a prize`, W / 2, y + 27);
      ctx.textAlign = 'left';
      y += bannerH;
    }

    // Ticket numbers
    ctx.fillStyle = '#fbbf24';
    ctx.font = `800 22px ${FONT}`;
    ctx.fillText('YOUR TICKET NUMBERS', PAD, y + 8);
    const gy = y + 56;
    slip.tickets.forEach((t, i) => {
      const x = PAD + (i % COLS) * (chipW + GAP);
      const cy = gy + Math.floor(i / COLS) * (CHIP_H + GAP);
      roundRect(ctx, x, cy, chipW, CHIP_H, 14);
      ctx.fillStyle = t.isWinner ? '#fbbf24' : 'rgba(124,58,237,0.25)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = t.isWinner ? '#f59e0b' : 'rgba(167,139,250,0.40)';
      ctx.stroke();
      ctx.fillStyle = t.isWinner ? '#1c1917' : '#ddd6fe';
      ctx.font = `700 22px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(fit(ctx, t.code, chipW - 16), x + chipW / 2, cy + 15);
      ctx.textAlign = 'left';
    });

    // Trust card
    const ky = gy + gridH + 28;
    roundRect(ctx, PAD, ky, W - PAD * 2, trustH, 22);
    ctx.fillStyle = 'rgba(56,189,248,0.07)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(125,211,252,0.30)';
    ctx.stroke();

    const tx = PAD + 28;
    const tw = W - PAD * 2 - 56;
    ctx.fillStyle = '#7dd3fc';
    ctx.font = `800 26px ${FONT}`;
    ctx.fillText('Why you can trust this draw', tx, ky + 28);
    ctx.fillStyle = '#d0d7ee';
    ctx.font = `600 21px ${FONT}`;
    ctx.fillText(fit(ctx, 'The result is provably fair. Anyone can re-check the winners.', tw), tx, ky + 74);
    slip.facts.forEach((fact, i) => {
      const fyy = ky + 118 + i * 58;
      ctx.fillStyle = '#8893bb';
      ctx.font = `600 17px ${FONT}`;
      ctx.fillText(fit(ctx, fact.label, tw), tx, fyy);
      ctx.fillStyle = '#ffffff';
      ctx.font = `${fact.mono ? '600 18px' : '700 22px'} ${fact.mono ? MONO : FONT}`;
      ctx.fillText(fit(ctx, fact.value, tw), tx, fyy + 24);
    });
    ctx.fillStyle = '#7dd3fc';
    ctx.font = `600 22px ${FONT}`;
    ctx.fillText(fit(ctx, `Verify: ${origin}/verify/${slip.campaignId}`, tw), tx, ky + 118 + slip.facts.length * 58 + 6);

    // Footer
    const fy = ky + trustH + 28;
    ctx.fillStyle = '#d0d7ee';
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText('Keep this slip as your proof of purchase.', PAD, fy);
    ctx.fillStyle = '#7581aa';
    ctx.font = `500 20px ${FONT}`;
    ctx.fillText(`Markhor LuckDraw · ${origin.replace(/^https?:\/\//, '')}`, PAD, fy + 36);

    return new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image could not be created'))), 'image/png');
    });
  };

  try {
    return await draw(true);
  } catch {
    return draw(false);
  }
}

/* ------------------------------------------------------------------ modal */

function SlipModal({ group, holder, onClose }) {
  const origin = window.location.origin;
  const [snap] = useState(group); // the list refreshes in the background; keep what was opened
  const [state, setState] = useState({ slip: null, blob: null, url: '', error: '' });
  const [msg, setMsg] = useState('');
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    let objectUrl = '';
    (async () => {
      let fairness = null;
      try {
        const res = await api.get(`/campaigns/${snap.campaign.id}`);
        fairness = res.data.campaign.fairness;
      } catch {
        /* the slip still works without the fairness proof */
      }
      const slip = buildSlip(snap, holder, fairness);
      try {
        const blob = await renderSlipPng(slip, origin);
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setState({ slip, blob, url: objectUrl, error: '' });
      } catch {
        if (!cancelled) setState({ slip, blob: null, url: '', error: 'Could not create the slip image. You can still print it.' });
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [snap, holder, origin]);

  const { slip, blob, url, error } = state;
  const base = fileBase(snap.campaign.title, 'Markhor-ticket-slip');

  async function share() {
    if (!blob) return;
    setMsg('');
    try {
      const file = new File([blob], `${base}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `My tickets: ${slip.title}`,
          text: `My ${slip.count} ticket${slip.count === 1 ? '' : 's'} for ${slip.title} on Markhor LuckDraw. Verify the draw: ${origin}/verify/${slip.campaignId}`,
        });
      } else {
        downloadBlob(blob, `${base}.png`);
        setMsg('Sharing is not available in this browser, so the image was saved instead.');
      }
    } catch (err) {
      if (err && err.name !== 'AbortError') setMsg('Could not share the slip. Try "Save image" instead.');
    }
  }

  function print() {
    const prev = document.title;
    document.title = base;
    const restore = () => {
      document.title = prev;
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore);
    window.print();
  }

  const cell = { padding: '6px 8px', borderBottom: '1px solid #d4d4d8', fontSize: 13, verticalAlign: 'top' };

  return createPortal(
    <>
      <div
        className="no-print fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/80 p-4 backdrop-blur-sm"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-label="Ticket slip"
      >
        <div className="card my-8 w-full max-w-xl animate-slideUp space-y-4 p-5 sm:p-6" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-extrabold">Your ticket slip</h2>
              <p className="text-sm text-slate-400">Proof of your tickets. Save it, share it or print it.</p>
            </div>
            <button className="btn-ghost h-9 w-9 p-0" onClick={onClose} aria-label="Close" title="Close">
              <Icon name="x" size={18} />
            </button>
          </div>

          {!slip && <Spinner label="Preparing your slip..." />}
          {error && <p className="text-sm text-amber-200">{error}</p>}
          {url && <img src={url} alt="Your ticket slip" className="w-full rounded-xl border border-white/10" />}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-gold"
              disabled={!blob}
              onClick={() => blob && downloadBlob(blob, `${base}.png`)}
            >
              <Icon name="download" size={16} />
              Save image
            </button>
            {canShare && (
              <button type="button" className="btn-ghost" disabled={!blob} onClick={share}>
                <Icon name="share" size={16} />
                Share
              </button>
            )}
            <button type="button" className="btn-ghost" disabled={!slip} onClick={print}>
              <Icon name="printer" size={16} />
              Print / PDF
            </button>
          </div>
          {msg && <p className="text-xs text-amber-200">{msg}</p>}
        </div>
      </div>

      {/* Print sheet (white paper). Hidden on screen. */}
      {slip && (
        <div
          className="print-area hidden print:block"
          style={{ background: '#fff', color: '#111', fontFamily: 'Arial, Helvetica, sans-serif' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, borderBottom: '3px solid #6d28d9', paddingBottom: 12 }}>
            <img src="/markhor-logo.svg" alt="" width="48" height="48" />
            <div>
              <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: 1, color: '#4c1d95' }}>MARKHOR LUCKDRAW</div>
              <div style={{ fontSize: 12, color: '#52525b' }}>Ticket slip</div>
            </div>
          </div>

          <h1 style={{ fontSize: 24, fontWeight: 800, margin: '18px 0 10px' }}>{slip.title}</h1>
          {slip.wins > 0 && (
            <div style={{ background: '#fef3c7', border: '1px solid #f59e0b', padding: 8, fontWeight: 700, marginBottom: 10 }}>
              WINNER! {slip.wins} of your tickets won a prize.
            </div>
          )}

          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <tbody>
              {[
                ['Ticket holder', slip.holder],
                ['Tickets', String(slip.count)],
                ['Amount', slip.amount],
                ['Order reference', slip.orders.join(', ') || '-'],
                ['First purchase', slip.firstDate],
                ['Draw closes', slip.closes],
                ['Draw status', slip.status],
                ['Slip issued', slip.issuedAt],
              ].map(([k, v]) => (
                <tr key={k}>
                  <td style={{ ...cell, width: 150, color: '#52525b' }}>{k}</td>
                  <td style={{ ...cell, fontWeight: 700 }}>{v}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h2 style={{ fontSize: 13, textTransform: 'uppercase', letterSpacing: 1, color: '#52525b', margin: '18px 0 6px' }}>
            Your ticket numbers
          </h2>
          <div>
            {slip.tickets.map((t) => (
              <span
                key={t.code}
                style={{
                  display: 'inline-block',
                  margin: '0 6px 6px 0',
                  padding: '4px 8px',
                  border: t.isWinner ? '2px solid #f59e0b' : '1px solid #a1a1aa',
                  background: t.isWinner ? '#fef3c7' : '#fafafa',
                  fontFamily: 'Consolas, "Courier New", monospace',
                  fontWeight: 700,
                  fontSize: 12,
                }}
              >
                {t.code}
              </span>
            ))}
          </div>

          <div style={{ marginTop: 16, padding: 10, border: '1px solid #d4d4d8', fontSize: 11, color: '#3f3f46' }}>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>Why you can trust this draw</div>
            <div style={{ marginBottom: 3 }}>The result is provably fair. Anyone can re-check the winners.</div>
            {slip.facts.map((fact) => (
              <div key={fact.label} style={{ marginBottom: 3 }}>
                {fact.label}:{' '}
                <b style={{ fontFamily: fact.mono ? 'Consolas, "Courier New", monospace' : 'inherit', wordBreak: 'break-all' }}>
                  {fact.value}
                </b>
              </div>
            ))}
            <div>
              Verify: <b>{`${origin}/verify/${slip.campaignId}`}</b>
            </div>
          </div>

          <p style={{ marginTop: 14, fontSize: 12, color: '#52525b' }}>
            Keep this slip as your proof of purchase. Markhor LuckDraw · {origin.replace(/^https?:\/\//, '')}
          </p>
        </div>
      )}
    </>,
    document.body
  );
}

/** Button for one draw in "My tickets". Renders nothing when the customer holds no active ticket. */
export default function TicketSlip({ group }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const hasTickets = group.tickets.some((t) => t.paymentStatus !== 'refunded');
  if (!hasTickets) return null;

  return (
    <>
      <button type="button" className="btn-ghost px-3 py-2" onClick={() => setOpen(true)}>
        <Icon name="receipt" size={16} />
        Ticket slip
      </button>
      {open && <SlipModal group={group} holder={(user && user.name) || 'Ticket holder'} onClose={() => setOpen(false)} />}
    </>
  );
}
