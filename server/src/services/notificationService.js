'use strict';

/**
 * Sends the "your payment was approved" email to the buyer.
 * - Needs the `nodemailer` package and SMTP_* values in server/.env.
 * - If either is missing, nothing is sent and a short note is printed in the server console.
 * - It never throws: a mail problem must not undo a payment approval.
 */

const { isPlaceholderEmail } = require('../utils/contact');

let transporter = null;
let warned = false;
let lastProblem = '';

function warnOnce(message) {
  lastProblem = message.replace(/^Approval email not sent: /, '');
  if (warned) return;
  warned = true;
  console.warn(`[mail] ${message}`);
}

function getTransporter() {
  if (transporter) return transporter;
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    warnOnce('Approval email not sent: set SMTP_HOST, SMTP_USER and SMTP_PASS in server/.env.');
    return null;
  }
  lastProblem = '';
  let nodemailer;
  try {
    // eslint-disable-next-line global-require
    nodemailer = require('nodemailer');
  } catch {
    warnOnce('Approval email not sent: run "npm install" in the server folder (nodemailer is missing).');
    return null;
  }
  const port = Number(SMTP_PORT) || 587;
  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
  return transporter;
}

const BRAND = process.env.MAIL_FROM_NAME || 'Markhor LuckDraw';

/** "Markhor LuckDraw" <address>: a named sender looks far more trustworthy to spam filters than a bare address. */
function fromHeader() {
  const raw = process.env.MAIL_FROM || process.env.SMTP_USER || '';
  return raw.includes('<') ? raw : `"${BRAND}" <${raw}>`;
}

const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** order must have `user` and `campaign` populated. */
async function sendPaymentApproved(order) {
  try {
    const to = order.user && order.user.email;
    if (!to || isPlaceholderEmail(to)) return; // phone sign-ups have no real email
    const mail = getTransporter();
    if (!mail) return;

    const amount = `${order.currency.code} ${order.currency.amount}`;
    const title = order.campaign && order.campaign.title ? order.campaign.title : 'your draw';
    const range =
      order.firstNumber && order.lastNumber ? `Ticket numbers: ${order.firstNumber} to ${order.lastNumber}` : '';
    const name = order.user.name || 'Customer';

    const text = [
      `Hello ${name},`,
      '',
      'Your transaction has been approved successfully.',
      '',
      `Order: ${order.orderId}`,
      `Transaction ID: ${order.successTxnId}`,
      order.receiptNo ? `Receipt: ${order.receiptNo}` : null,
      `Draw: ${title}`,
      `Tickets: ${order.quantity}`,
      range,
      `Amount: ${amount}`,
      '',
      'Your tickets are now in the My Tickets page. Good luck!',
    ]
      .filter((l) => l !== null)
      .join('\n');

    const html = `<p>Hello ${esc(name)},</p>
<p><b>Your transaction has been approved successfully.</b></p>
<table cellpadding="4">
<tr><td>Order</td><td><b>${esc(order.orderId)}</b></td></tr>
<tr><td>Transaction ID</td><td><b>${esc(order.successTxnId)}</b></td></tr>
${order.receiptNo ? `<tr><td>Receipt</td><td><b>${esc(order.receiptNo)}</b></td></tr>` : ''}
<tr><td>Draw</td><td>${esc(title)}</td></tr>
<tr><td>Tickets</td><td>${esc(order.quantity)}</td></tr>
${range ? `<tr><td>Numbers</td><td>${esc(range.replace('Ticket numbers: ', ''))}</td></tr>` : ''}
<tr><td>Amount</td><td>${esc(amount)}</td></tr>
</table>
<p>Your tickets are now in the My Tickets page. Good luck!</p>`;

    await mail.sendMail({
      from: fromHeader(),
      replyTo: process.env.MAIL_REPLY_TO || undefined,
      to,
      subject: `Payment approved - order ${order.orderId}`,
      text,
      html,
    });
  } catch (err) {
    console.error('[mail] could not send approval email:', err.message);
  }
}

/**
 * Sends the admin's reply to a Contact-page message. Unlike the other emails this one reports the result,
 * so the admin sees at once if it could not be sent. Returns { ok, error }.
 */
async function sendContactReply({ to, name, subject, body, original, replyTo }) {
  const mail = getTransporter();
  if (!mail) return { ok: false, error: lastProblem || 'Email is not set up on the server (SMTP settings are missing).' };
  try {
    // Kept plain on purpose: no fake "Re:" thread, no quoted copy of their text and no heavy styling,
    // because spam filters treat those as signs of a scam or a bulk mailing.
    const text = `Hello ${name || ''},\n\n${body}\n\nRegards,\n${BRAND} support`;
    const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5"><p>Hello ${esc(name)},</p>
<div style="white-space:pre-line">${esc(body)}</div>
<p>Regards,<br>${esc(BRAND)} support</p></div>`;
    await mail.sendMail({
      from: fromHeader(),
      replyTo: replyTo || process.env.MAIL_REPLY_TO || undefined,
      to,
      subject: `Our reply to your message: ${subject}`,
      text,
      html,
    });
    return { ok: true };
  } catch (err) {
    console.error('[mail] could not send the contact reply:', err.message);
    return { ok: false, error: `The email could not be sent: ${err.message}` };
  }
}

/**
 * Tells the buyer we received their payment details and are checking them. Sent from the admin's mailbox
 * (SMTP_USER / MAIL_FROM). `user` needs name and email. Never throws.
 */
async function sendPaymentReceived(order, user) {
  try {
    const to = user && user.email;
    if (!to || isPlaceholderEmail(to)) return;
    const mail = getTransporter();
    if (!mail) return;
    const p = order.proof || {};
    const amount = `${order.currency.code} ${order.currency.amount}`;
    const name = (order.contact && order.contact.name) || user.name || 'Customer';
    const rows = [
      ['Order', order.orderId],
      ['Transaction ID', order.successTxnId],
      ['Amount', amount],
      ['Paid to', order.method && order.method.label],
      ['Your bank transaction ID', p.txnId],
    ].filter(([, v]) => v);
    const text = [
      `Hello ${name},`,
      '',
      'We have received your payment details. We are now checking that the money reached our account.',
      'You will get another email as soon as your payment is approved and your tickets are issued.',
      '',
      ...rows.map(([k, v]) => `${k}: ${v}`),
    ].join('\n');
    const html = `<p>Hello ${esc(name)},</p>
<p><b>We have received your payment details.</b> We are now checking that the money reached our account. You will get another email as soon as your payment is approved and your tickets are issued.</p>
<table cellpadding="4">${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`).join('')}</table>`;
    await mail.sendMail({
      from: fromHeader(),
      replyTo: process.env.MAIL_REPLY_TO || undefined,
      to,
      subject: `We received your payment details - order ${order.orderId}`,
      text,
      html,
    });
  } catch (err) {
    console.error('[mail] could not send the payment received email:', err.message);
  }
}

/**
 * Tells the admin right away that a buyer has sent payment details, so nobody waits unnoticed.
 * Goes to ADMIN_NOTIFY_EMAIL, or to the sending mailbox (SMTP_USER) if that is not set. Never throws.
 */
async function sendNewPaymentAlert(order) {
  try {
    const to = process.env.ADMIN_NOTIFY_EMAIL || process.env.SMTP_USER;
    if (!to) return;
    const mail = getTransporter();
    if (!mail) return;
    const p = order.proof || {};
    const amount = `${order.currency.code} ${order.currency.amount}`;
    const rows = [
      ['Order', order.orderId],
      ['Amount to receive', amount],
      ['Paid to', order.method && order.method.label],
      ['Buyer', order.contact && order.contact.name],
      ['Sender bank / wallet', p.senderBank],
      ['Sender name', p.senderName],
      ['Sender account', p.senderAccount],
      ['Bank transaction ID', p.txnId],
    ].filter(([, v]) => v);
    const text = `A buyer says they have paid. Check your account, then approve in the admin panel.\n\n${rows
      .map(([k, v]) => `${k}: ${v}`)
      .join('\n')}`;
    const html = `<p><b>A buyer says they have paid.</b> Check your account, then approve in the admin panel.</p><table cellpadding="4">${rows
      .map(([k, v]) => `<tr><td>${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`)
      .join('')}</table>`;
    await mail.sendMail({
      from: fromHeader(),
      to,
      subject: `New payment to verify - ${order.orderId} (${amount})`,
      text,
      html,
    });
  } catch (err) {
    console.error('[mail] could not send the new payment alert:', err.message);
  }
}

/** True when SMTP_* values are filled in (does not prove they are correct). */
const isMailConfigured = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

/** Verification code by email. Returns { status: 'sent' | 'failed' | 'skipped', error? }. Never throws. */
async function sendOtpEmailResult(to, name, code) {
  try {
    if (!to) return { status: 'skipped', error: 'No email address' };
    const mail = getTransporter();
    if (!mail) return { status: 'skipped', error: lastProblem || 'Email is not set up' };
    const who = name || 'there';
    const text = [
      `Hello ${who},`,
      '',
      `Use this code to finish creating your ${BRAND} account:`,
      '',
      code,
      '',
      'The code expires in 10 minutes.',
      'If you did not sign up, you can ignore this email. Nobody can use your account without this code.',
      '',
      `- The ${BRAND} team`,
    ].join('\n');
    const html = `<!doctype html>
<html lang="en"><body style="margin:0;padding:0;background:#f4f5fb">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5fb;padding:24px 0"><tr><td align="center">
<table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;background:#ffffff;border-radius:12px;font-family:Arial,Helvetica,sans-serif;color:#1e2547">
<tr><td style="padding:28px 28px 8px"><div style="font-size:18px;font-weight:bold">${esc(BRAND)}</div></td></tr>
<tr><td style="padding:8px 28px"><p style="margin:0 0 12px">Hello ${esc(who)},</p>
<p style="margin:0 0 16px">Use this code to finish creating your account:</p>
<div style="font-size:32px;font-weight:bold;letter-spacing:6px;text-align:center;background:#f4f5fb;border-radius:8px;padding:16px">${esc(code)}</div>
<p style="margin:16px 0 0;font-size:14px;color:#555">The code expires in 10 minutes.</p></td></tr>
<tr><td style="padding:16px 28px 28px;font-size:12px;color:#888">If you did not sign up, you can safely ignore this email. Nobody can use your account without this code.</td></tr>
</table></td></tr></table></body></html>`;

    await mail.sendMail({
      from: fromHeader(),
      replyTo: process.env.MAIL_REPLY_TO || undefined,
      to,
      // The code is in the subject, the way Google, Microsoft and banks do it, so it shows in the phone
      // notification and in the inbox list without opening the email.
      subject: `${code} is your ${BRAND} verification code`,
      text,
      html,
      headers: { 'X-Auto-Response-Suppress': 'All', 'Auto-Submitted': 'auto-generated' },
    });
    return { status: 'sent' };
  } catch (err) {
    console.error('[mail] could not send the verification code:', err.message);
    return { status: 'failed', error: `Email failed: ${String(err.message).slice(0, 200)}` };
  }
}

/** Same as above but returns only true (sent) or false. */
async function sendOtpEmail(to, name, code) {
  return (await sendOtpEmailResult(to, name, code)).status === 'sent';
}

module.exports = {
  sendPaymentApproved,
  sendPaymentReceived,
  sendContactReply,
  sendNewPaymentAlert,
  sendOtpEmail,
  sendOtpEmailResult,
  isMailConfigured,
};
