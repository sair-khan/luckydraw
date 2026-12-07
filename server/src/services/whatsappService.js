'use strict';

/**
 * WhatsApp confirmation sent to the buyer when their tickets are issued.
 *
 * Providers (choose one with WHATSAPP_PROVIDER in server/.env; no extra npm package is needed):
 *   - "twilio": Twilio WhatsApp API
 *   - "meta"  : WhatsApp Business Cloud API (Meta)
 *   - "off"   : nothing is sent (default)
 *
 * WhatsApp only lets a business start a conversation with an APPROVED TEMPLATE. With "meta" set
 * WHATSAPP_TEMPLATE_NAME; with "twilio" set TWILIO_WHATSAPP_CONTENT_SID. Both templates take the same
 * 6 variables, in this order:
 *   {{1}} customer name   {{2}} transaction ID   {{3}} order reference
 *   {{4}} draw title      {{5}} tickets (count + numbers)   {{6}} amount paid
 * Without a template the plain text message is sent, which only works inside WhatsApp's 24 hour window
 * (for example the Twilio sandbox, or a customer who just messaged your number).
 *
 * Nothing here ever throws: a WhatsApp problem must not undo a payment approval.
 */

const PROVIDERS = ['twilio', 'meta'];
let warned = false;

function warnOnce(message) {
  if (warned) return;
  warned = true;
  console.warn(`[whatsapp] ${message}`);
}

const provider = () => String(process.env.WHATSAPP_PROVIDER || 'off').trim().toLowerCase();
const isEnabled = () => PROVIDERS.includes(provider());

/**
 * Turns what the buyer typed into "+<country code><number>", or null if it is not a usable number.
 *   +92 300 1234567 -> +923001234567      0300-1234567 -> +923001234567 (default country code)
 *   0092 300 1234567 -> +923001234567     3001234567   -> +923001234567
 */
function normalizeNumber(raw) {
  const text = String(raw == null ? '' : raw).trim();
  if (!text) return null;
  const hasPlus = text.startsWith('+');
  let digits = text.replace(/\D/g, '');
  if (!digits) return null;

  const cc = String(process.env.WHATSAPP_DEFAULT_COUNTRY_CODE || '92').replace(/\D/g, '') || '92';
  if (!hasPlus) {
    if (digits.startsWith('00')) digits = digits.slice(2);
    else if (digits.startsWith('0')) digits = cc + digits.slice(1);
    else if (cc === '92' && digits.length === 10 && digits.startsWith('3')) digits = cc + digits;
  }
  return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null;
}

const clientUrl = () => String(process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, '');

function when(date) {
  if (!date) return '';
  try {
    return new Date(date).toLocaleString('en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: process.env.WHATSAPP_TIMEZONE || 'Asia/Karachi',
    });
  } catch {
    return new Date(date).toISOString();
  }
}

function ticketSummary(codes) {
  if (codes.length === 0) return '-';
  if (codes.length <= 20) return codes.join(', ');
  return `${codes[0]} to ${codes[codes.length - 1]} (${codes.length} tickets)`;
}

/** data: { name, transactionId, orderId, title, endsAt, codes, amountText, isTest, campaignId } */
function buildMessage(data) {
  const codes = data.codes || [];
  const summary = ticketSummary(codes);
  const name = data.name || 'Customer';
  const closes = when(data.endsAt);

  const text = [
    data.isTest ? '✅ *Payment confirmed (TEST, no real money)* · Markhor LuckDraw' : '✅ *Payment confirmed* · Markhor LuckDraw',
    '',
    `Hi ${name}, your transaction is confirmed and your tickets are issued.`,
    '',
    `*Transaction ID:* ${data.transactionId || data.orderId}`,
    `*Order:* ${data.orderId}`,
    `*Draw:* ${data.title}`,
    `*Tickets (${codes.length}):* ${summary}`,
    `*Amount:* ${data.amountText}`,
    closes ? `*Draw closes:* ${closes}` : null,
    '',
    data.campaignId ? `Verify the draw any time: ${clientUrl()}/verify/${data.campaignId}` : null,
    `Your tickets: ${clientUrl()}/my-tickets`,
    '',
    'Good luck! 🍀',
  ]
    .filter((line) => line !== null)
    .join('\n');

  const params = [name, data.transactionId || data.orderId, data.orderId, data.title, `${codes.length}: ${summary}`, data.amountText];
  return { text, params };
}

// Template variables may not contain new lines, tabs or long runs of spaces, and must be short.
const clean = (s) =>
  String(s == null ? '' : s)
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/ {5,}/g, '    ')
    .trim()
    .slice(0, 900) || '-';

async function postJson(url, { headers, body }) {
  const res = await fetch(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(15000) });
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

async function sendTwilio(to, message) {
  const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_WHATSAPP_FROM: from } = process.env;
  if (!sid || !token || !from) {
    throw new Error('Twilio is not set up: add TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_WHATSAPP_FROM to server/.env');
  }
  const body = new URLSearchParams({
    From: from.startsWith('whatsapp:') ? from : `whatsapp:${from}`,
    To: `whatsapp:${to}`,
  });
  const contentSid = message.otp ? process.env.TWILIO_WHATSAPP_OTP_CONTENT_SID : process.env.TWILIO_WHATSAPP_CONTENT_SID;
  if (contentSid) {
    body.set('ContentSid', contentSid);
    body.set('ContentVariables', JSON.stringify(Object.fromEntries(message.params.map((p, i) => [String(i + 1), clean(p)]))));
  } else {
    body.set('Body', message.text);
  }
  const { res, data } = await postJson(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });
  if (!res.ok) throw new Error(data.message || `Twilio error ${res.status}`);
  return data.sid;
}

async function sendMeta(to, message) {
  const { WHATSAPP_TOKEN: token, WHATSAPP_PHONE_NUMBER_ID: phoneId } = process.env;
  if (!token || !phoneId) {
    throw new Error('WhatsApp Cloud API is not set up: add WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID to server/.env');
  }
  const template = message.otp ? process.env.WHATSAPP_OTP_TEMPLATE_NAME : process.env.WHATSAPP_TEMPLATE_NAME;
  const components = [{ type: 'body', parameters: message.params.map((p) => ({ type: 'text', text: clean(p) })) }];
  // WhatsApp "authentication" templates also need the code in their copy-code button.
  if (message.otp && String(process.env.WHATSAPP_OTP_TEMPLATE_BUTTON).toLowerCase() === 'true') {
    components.push({ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: clean(message.params[0]) }] });
  }
  const payload = template
    ? {
        messaging_product: 'whatsapp',
        to: to.replace(/^\+/, ''),
        type: 'template',
        template: {
          name: template,
          language: { code: process.env.WHATSAPP_TEMPLATE_LANG || 'en' },
          components,
        },
      }
    : { messaging_product: 'whatsapp', to: to.replace(/^\+/, ''), type: 'text', text: { body: message.text } };

  const version = process.env.WHATSAPP_API_VERSION || 'v21.0';
  const { res, data } = await postJson(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error((data.error && data.error.message) || `WhatsApp Cloud API error ${res.status}`);
  return data.messages && data.messages[0] && data.messages[0].id;
}

/** Sends one confirmation. Returns { status: 'sent' | 'failed' | 'skipped', id?, error? } and never throws. */
async function sendConfirmation(data) {
  if (!data.to) return { status: 'skipped', error: 'No WhatsApp number on this order' };
  if (!isEnabled()) {
    warnOnce('Not sent: set WHATSAPP_PROVIDER=twilio or meta in server/.env (see .env.example).');
    return { status: 'skipped', error: 'WhatsApp sending is switched off (WHATSAPP_PROVIDER)' };
  }
  try {
    if (typeof fetch !== 'function') throw new Error('This Node.js version has no fetch. Use Node 18 or newer.');
    const message = buildMessage(data);
    const id = provider() === 'twilio' ? await sendTwilio(data.to, message) : await sendMeta(data.to, message);
    return { status: 'sent', id };
  } catch (err) {
    console.error('[whatsapp] could not send:', err.message);
    return { status: 'failed', error: String(err.message).slice(0, 300) };
  }
}

/**
 * Sends a one-time verification code. Same result shape as sendConfirmation; never throws.
 * With a template set (WHATSAPP_OTP_TEMPLATE_NAME / TWILIO_WHATSAPP_OTP_CONTENT_SID) its only variable {{1}} is the code.
 */
async function sendOtp(to, code) {
  if (!to) return { status: 'skipped', error: 'No WhatsApp number' };
  if (!isEnabled()) return { status: 'skipped', error: 'WhatsApp sending is switched off (WHATSAPP_PROVIDER)' };
  try {
    if (typeof fetch !== 'function') throw new Error('This Node.js version has no fetch. Use Node 18 or newer.');
    const message = {
      otp: true,
      params: [code],
      text: `Your Markhor LuckDraw verification code is *${code}*. It expires in 10 minutes. Do not share it with anyone.`,
    };
    const id = provider() === 'twilio' ? await sendTwilio(to, message) : await sendMeta(to, message);
    return { status: 'sent', id };
  } catch (err) {
    console.error('[whatsapp] could not send the verification code:', err.message);
    return { status: 'failed', error: String(err.message).slice(0, 300) };
  }
}

/**
 * Sends the confirmation for an approved order and records the result on the order.
 * order needs `user` and `campaign` populated; tickets are the tickets just issued.
 */
async function sendForOrder(order, tickets) {
  const campaign = order.campaign && order.campaign.title ? order.campaign : null;
  const result = await sendConfirmation({
    to: order.contact && order.contact.whatsapp,
    name: (order.contact && order.contact.name) || (order.user && order.user.name) || 'Customer',
    transactionId: order.successTxnId,
    orderId: order.orderId,
    title: campaign ? campaign.title : 'your draw',
    endsAt: campaign && campaign.endsAt,
    campaignId: order.campaign && (order.campaign._id || order.campaign),
    codes: tickets.map((t) => t.code),
    amountText: `${order.currency.code} ${order.currency.amount}`,
    isTest: Boolean(order.isTest),
  });

  try {
    // eslint-disable-next-line global-require
    const Order = require('../models/Order');
    await Order.updateOne(
      { _id: order._id },
      { $set: { whatsappNotice: { status: result.status, at: new Date(), error: result.error, messageId: result.id } } }
    );
  } catch (err) {
    console.error('[whatsapp] could not record the result:', err.message);
  }
  return result;
}

module.exports = { normalizeNumber, isEnabled, buildMessage, sendConfirmation, sendOtp, sendForOrder };
