'use strict';

const nodemailer = require('nodemailer');

const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let transporter = null;

function getTransporter() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return null;
  if (!transporter) {
    const port = Number(SMTP_PORT) || 587;
    transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });
  }
  return transporter;
}

/**
 * Emails the buyer after the admin approves their payment.
 * Never throws: a mail problem must not undo an approved order.
 */
async function sendPaymentConfirmation({ to, name, orderId, successTxnId, receiptNo, amount, methodLabel, campaignTitle, tickets }) {
  const t = getTransporter();
  if (!t) {
    console.warn('[mail] SMTP is not configured, confirmation email skipped.');
    return false;
  }
  if (!to) return false;

  const codes = (tickets || []).map((x) => x.code).join(', ');
  const rows = [
    ['Transaction ID', successTxnId],
    ['Order', orderId],
    ['Receipt no.', receiptNo],
    ['Draw', campaignTitle],
    ['Amount paid', amount],
    ['Paid to', methodLabel],
    ['Your tickets', codes],
  ].filter(([, v]) => v);

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto">
      <h2>Payment successful</h2>
      <p>Hi ${esc(name || 'there')}, your payment has been verified and your tickets are confirmed. Good luck!</p>
      <table style="width:100%;border-collapse:collapse">
        ${rows
          .map(
            ([k, v]) =>
              `<tr><td style="padding:6px 0;color:#666">${esc(k)}</td><td style="padding:6px 0;text-align:right"><b>${esc(v)}</b></td></tr>`
          )
          .join('')}
      </table>
      <p style="color:#888;font-size:12px">Keep this email as your payment confirmation.</p>
    </div>`;
  const text = `Payment successful\n\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}`;

  try {
    await t.sendMail({
      from: process.env.MAIL_FROM || process.env.SMTP_USER,
      to,
      subject: `Payment confirmed - ${successTxnId}`,
      text,
      html,
    });
    return true;
  } catch (err) {
    console.error('[mail] confirmation email failed:', err.message);
    return false;
  }
}

module.exports = { sendPaymentConfirmation };
