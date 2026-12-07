import { useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon.jsx';
import { dateTime, num, ordinalPrize } from '../lib/format.js';

/**
 * Winners list you can share. Three buttons:
 *  - Save image : a 1080px wide PNG, ready for Facebook / Instagram / WhatsApp / X status posts
 *  - Share      : opens the phone / browser share sheet with the image (falls back to saving it)
 *  - Print / PDF: a clean white A4 list (use "Save as PDF" in the print window)
 * Winner names are already partly hidden by the server, so nothing private is published.
 */

export const FONT = '"Plus Jakarta Sans", Inter, "Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif';
export const MONO = 'ui-monospace, "Cascadia Mono", Consolas, "Courier New", monospace';

export const fileBase = (title, prefix = 'Markhor-winners') => {
  const s = String(title || 'draw')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
  return `${prefix}-${s || 'draw'}`;
};

/** Public facts that prove the draw was fair (all already public on the draw page). */
export function fairnessFacts(campaign) {
  const f = (campaign && campaign.fairness) || {};
  const facts = [];
  if (f.serverHash) facts.push({ label: 'Seed commitment (SHA-256), published before the draw', value: f.serverHash, mono: true });
  if (f.publicEntropy && f.publicEntropy.value) {
    const src = [f.publicEntropy.source, f.publicEntropy.reference].filter(Boolean).join(' ');
    facts.push({ label: `Public randomness${src ? ` (${src})` : ''}`, value: String(f.publicEntropy.value), mono: true });
  }
  if (f.ticketsAtClose != null) facts.push({ label: 'Tickets in the draw', value: num(f.ticketsAtClose), mono: false });
  return facts;
}

const sortWinners = (winners) =>
  [...winners].sort((a, b) => a.prizeTier - b.prizeTier || a.position - b.position);

/* ------------------------------------------------------------------ canvas helpers */

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function fit(ctx, text, maxW) {
  let t = String(text ?? '');
  if (ctx.measureText(t).width <= maxW) return t;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t}…`;
}

export function wrapLines(ctx, text, maxW, maxLines) {
  const words = String(text ?? '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (!cur || ctx.measureText(next).width <= maxW) cur = next;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = fit(ctx, lines.slice(maxLines - 1).join(' '), maxW);
    return kept;
  }
  return lines.map((l) => fit(ctx, l, maxW));
}

export const loadLogo = () =>
  new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = '/markhor-logo.svg';
  });

/* ------------------------------------------------------------------ PNG */

async function renderWinnersPng({ campaign, winners, origin }) {
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      /* fonts are optional */
    }
  }
  const logo = await loadLogo();
  const rows = sortWinners(winners);

  const W = 1080;
  const PAD = 64;
  const ROW_H = 84;
  const ROW_GAP = 12;
  const TITLE_LH = 68;
  const facts = fairnessFacts(campaign);
  const TRUST_EXTRA = facts.length ? facts.length * 58 + 10 : 0;
  const FOOT_H = 270 + TRUST_EXTRA;

  const measure = document.createElement('canvas').getContext('2d');
  measure.font = `800 56px ${FONT}`;
  const titleLines = wrapLines(measure, campaign.title, W - PAD * 2, 3);
  const headerH = 328 + titleLines.length * TITLE_LH;
  const H = headerH + rows.length * (ROW_H + ROW_GAP) + FOOT_H;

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
    ctx.fillText('OFFICIAL WINNERS LIST', PAD, 192);

    ctx.fillStyle = '#ffffff';
    ctx.font = `800 56px ${FONT}`;
    titleLines.forEach((line, i) => ctx.fillText(line, PAD, 238 + i * TITLE_LH));

    const subY = 238 + titleLines.length * TITLE_LH + 6;
    ctx.fillStyle = '#aab4d6';
    ctx.font = `600 26px ${FONT}`;
    const sub = `Draw closed ${dateTime(campaign.endsAt)}  ·  ${num(campaign.ticketsSold)} tickets  ·  ${rows.length} winners`;
    ctx.fillText(fit(ctx, sub, W - PAD * 2), PAD, subY);

    // Winner rows
    rows.forEach((w, i) => {
      const y = headerH + i * (ROW_H + ROW_GAP);
      const grand = w.prizeTier === 1;

      roundRect(ctx, PAD, y, W - PAD * 2, ROW_H, 20);
      ctx.fillStyle = grand ? 'rgba(251,191,36,0.14)' : 'rgba(255,255,255,0.06)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = grand ? 'rgba(251,191,36,0.55)' : 'rgba(255,255,255,0.10)';
      ctx.stroke();

      // Number badge
      const cx = PAD + 46;
      const cy = y + ROW_H / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 26, 0, Math.PI * 2);
      const badge = ctx.createLinearGradient(cx - 26, cy - 26, cx + 26, cy + 26);
      if (grand) {
        badge.addColorStop(0, '#fcd34d');
        badge.addColorStop(1, '#f59e0b');
      } else {
        badge.addColorStop(0, '#7c3aed');
        badge.addColorStop(1, '#38bdf8');
      }
      ctx.fillStyle = badge;
      ctx.fill();
      ctx.fillStyle = grand ? '#1c1917' : '#ffffff';
      ctx.font = `800 24px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), cx, cy - 13);
      ctx.textAlign = 'left';

      // Prize
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 30px ${FONT}`;
      ctx.fillText(fit(ctx, w.prizeName, 520), PAD + 96, y + 13);
      ctx.fillStyle = '#8893bb';
      ctx.font = `600 20px ${FONT}`;
      ctx.fillText(`${ordinalPrize(w.prizeTier)} · #${w.position}`, PAD + 96, y + 52);

      // Ticket + winner (right aligned)
      const rx = W - PAD - 28;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fbbf24';
      ctx.font = `700 28px ${MONO}`;
      ctx.fillText(fit(ctx, w.ticketCode, 300), rx, y + 13);
      ctx.fillStyle = '#d0d7ee';
      ctx.font = `600 22px ${FONT}`;
      ctx.fillText(fit(ctx, w.winnerName, 300), rx, y + 50);
      ctx.textAlign = 'left';
    });

    // Footer
    const fy = headerH + rows.length * (ROW_H + ROW_GAP) + 16;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(PAD, fy, W - PAD * 2, 2);

    ctx.fillStyle = '#d0d7ee';
    ctx.font = `700 24px ${FONT}`;
    ctx.fillText('Provably fair: anyone can verify this result.', PAD, fy + 28);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = `600 22px ${FONT}`;
    ctx.fillText(fit(ctx, `${origin}/verify/${campaign.id}`, W - PAD * 2), PAD, fy + 66);

    // Proof that the draw was fair: commitment hash, public randomness, ticket count.
    facts.forEach((fact, i) => {
      const ty = fy + 108 + i * 58;
      ctx.fillStyle = '#8893bb';
      ctx.font = `600 17px ${FONT}`;
      ctx.fillText(fit(ctx, fact.label, W - PAD * 2), PAD, ty);
      ctx.fillStyle = '#ffffff';
      ctx.font = `${fact.mono ? '600 18px' : '700 22px'} ${fact.mono ? MONO : FONT}`;
      ctx.fillText(fit(ctx, fact.value, W - PAD * 2), PAD, ty + 24);
    });

    const btnY = fy + 112 + TRUST_EXTRA;
    roundRect(ctx, PAD, btnY, W - PAD * 2, 78, 22);
    const btn = ctx.createLinearGradient(PAD, 0, W - PAD, 0);
    btn.addColorStop(0, '#7c3aed');
    btn.addColorStop(0.6, '#6366f1');
    btn.addColorStop(1, '#38bdf8');
    ctx.fillStyle = btn;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 30px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(fit(ctx, `Join the next draw at ${origin.replace(/^https?:\/\//, '')}`, W - PAD * 2 - 40), W / 2, btnY + 22);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#7581aa';
    ctx.font = `500 18px ${FONT}`;
    ctx.fillText('Winner names are partly hidden to protect privacy.', PAD, btnY + 100);

    return new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image could not be created'))), 'image/png');
    });
  };

  try {
    return await draw(true);
  } catch {
    // If the browser refuses to export with the logo, make the image without it.
    return draw(false);
  }
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ------------------------------------------------------------------ component */

export default function WinnersShare({ campaign, winners }) {
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const origin = window.location.origin;
  const base = fileBase(campaign.title);
  const rows = sortWinners(winners);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  async function save() {
    setBusy('save');
    setMsg('');
    try {
      downloadBlob(await renderWinnersPng({ campaign, winners, origin }), `${base}.png`);
    } catch {
      setMsg('Could not create the image. Please try again.');
    } finally {
      setBusy('');
    }
  }

  async function share() {
    setBusy('share');
    setMsg('');
    try {
      const blob = await renderWinnersPng({ campaign, winners, origin });
      const file = new File([blob], `${base}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `${campaign.title}: winners`,
          text: `Winners of ${campaign.title} on Markhor LuckDraw. Verify it yourself: ${origin}/verify/${campaign.id}`,
        });
      } else {
        downloadBlob(blob, `${base}.png`);
        setMsg('Sharing is not available in this browser, so the image was saved instead.');
      }
    } catch (err) {
      if (err && err.name !== 'AbortError') setMsg('Could not share the image. Try "Save image" instead.');
    } finally {
      setBusy('');
    }
  }

  function print() {
    // The PDF / print window uses the page title as the file name.
    const prev = document.title;
    document.title = base;
    const restore = () => {
      document.title = prev;
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore);
    window.print();
  }

  const cell = { padding: '7px 8px', borderBottom: '1px solid #d4d4d8', fontSize: 13, verticalAlign: 'top' };

  return (
    <div className="flex flex-col items-start gap-1.5 sm:items-end">
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-ghost px-3 py-2" onClick={save} disabled={Boolean(busy)}>
          <Icon name="download" size={16} />
          {busy === 'save' ? 'Creating...' : 'Save image'}
        </button>
        {canShare && (
          <button type="button" className="btn-ghost px-3 py-2" onClick={share} disabled={Boolean(busy)}>
            <Icon name="share" size={16} />
            {busy === 'share' ? 'Creating...' : 'Share'}
          </button>
        )}
        <button type="button" className="btn-ghost px-3 py-2" onClick={print} disabled={Boolean(busy)}>
          <Icon name="printer" size={16} />
          Print / PDF
        </button>
      </div>
      {msg && <p className="text-xs text-amber-200">{msg}</p>}

      {/* Print sheet: lives directly under <body> so the print styles show only this. Hidden on screen. */}
      {createPortal(
        <div
          className="print-area hidden print:block"
          style={{ background: '#fff', color: '#111', fontFamily: 'Arial, Helvetica, sans-serif' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, borderBottom: '3px solid #6d28d9', paddingBottom: 12 }}>
            <img src="/markhor-logo.svg" alt="" width="48" height="48" />
            <div>
              <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: 1, color: '#4c1d95' }}>MARKHOR LUCKDRAW</div>
              <div style={{ fontSize: 12, color: '#52525b' }}>Official winners list</div>
            </div>
          </div>

          <h1 style={{ fontSize: 24, fontWeight: 800, margin: '18px 0 4px' }}>{campaign.title}</h1>
          <p style={{ fontSize: 12, color: '#52525b', margin: '0 0 14px' }}>
            Draw closed {dateTime(campaign.endsAt)} · {num(campaign.ticketsSold)} tickets · {rows.length} winners
          </p>

          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#f4f4f5' }}>
                <th style={{ ...cell, textAlign: 'left', width: 36 }}>#</th>
                <th style={{ ...cell, textAlign: 'left' }}>Prize</th>
                <th style={{ ...cell, textAlign: 'left' }}>Ticket</th>
                <th style={{ ...cell, textAlign: 'left' }}>Winner</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((w, i) => (
                <tr key={`${w.prizeTier}-${w.position}`} style={{ breakInside: 'avoid' }}>
                  <td style={cell}>{i + 1}</td>
                  <td style={cell}>
                    <b>{w.prizeName}</b>
                    <div style={{ fontSize: 11, color: '#71717a' }}>
                      {ordinalPrize(w.prizeTier)} #{w.position}
                    </div>
                  </td>
                  <td style={{ ...cell, fontFamily: 'Consolas, "Courier New", monospace', fontWeight: 700 }}>{w.ticketCode}</td>
                  <td style={cell}>{w.winnerName}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {fairnessFacts(campaign).length > 0 && (
            <div style={{ marginTop: 16, padding: 10, border: '1px solid #d4d4d8', fontSize: 11, color: '#3f3f46' }}>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>Proof of fairness</div>
              {fairnessFacts(campaign).map((fact) => (
                <div key={fact.label} style={{ marginBottom: 3 }}>
                  {fact.label}:{' '}
                  <b style={{ fontFamily: fact.mono ? 'Consolas, "Courier New", monospace' : 'inherit', wordBreak: 'break-all' }}>
                    {fact.value}
                  </b>
                </div>
              ))}
            </div>
          )}

          <div style={{ marginTop: 18, paddingTop: 10, borderTop: '1px solid #d4d4d8', fontSize: 12, color: '#3f3f46' }}>
            <div>
              This draw is provably fair. Verify the result yourself: <b>{`${origin}/verify/${campaign.id}`}</b>
            </div>
            <div style={{ marginTop: 4 }}>
              Join the next draw: <b>{origin.replace(/^https?:\/\//, '')}</b> · Winner names are partly hidden to protect privacy.
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
