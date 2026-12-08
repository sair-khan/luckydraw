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
<tr><td>Draw</td><td>${esc(title)}</td></tr>
<tr><td>Tickets</td><td>${esc(order.quantity)}</td></tr>
${range ? `<tr><td>Numbers</td><td>${esc(range.replace('Ticket numbers: ', ''))}</td></tr>` : ''}
<tr><td>Amount</td><td>${esc(amount)}</td></tr>
</table>
<p>Your tickets are now in the My Tickets page. Good luck!</p>`;

    await mail.sendMail({
      from: process.env.MAIL_FROM || process.env.SMTP_USER,
      to,
      subject: `Payment approved - order ${order.orderId}`,
      text,
      html,
    });
  } catch (err) {
    console.error('[mail] could not send approval email:', err.message);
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
    await mail.sendMail({
      from: process.env.MAIL_FROM || process.env.SMTP_USER,
      to,
      subject: `Your Markhor LuckDraw verification code: ${code}`,
      text: `Hello ${name || 'there'},\n\nYour verification code is ${code}. It expires in 10 minutes.\nDo not share it with anyone.`,
      html: `<p>Hello ${esc(name || 'there')},</p><p>Your verification code is <b style="font-size:22px;letter-spacing:3px">${esc(code)}</b>.</p><p>It expires in 10 minutes. Do not share it with anyone.</p>`,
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

module.exports = { sendPaymentApproved, sendOtpEmail, sendOtpEmailResult, isMailConfigured };
