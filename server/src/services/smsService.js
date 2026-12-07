'use strict';

/**
 * Text messages (SMS) through Twilio, used for sign-up verification codes.
 * Needs in server/.env: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and ONE of
 *   TWILIO_SMS_FROM (your Twilio phone number, e.g. +15551234567)
 *   TWILIO_MESSAGING_SERVICE_SID (starts with MG)
 * No extra npm package is needed. Never throws.
 */

let warned = false;

async function sendSms(to, text) {
  const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_SMS_FROM: from, TWILIO_MESSAGING_SERVICE_SID: service } =
    process.env;
  if (!sid || !token || !(from || service)) {
    if (!warned) {
      warned = true;
      console.warn('[sms] Not sent: add TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_SMS_FROM to server/.env');
    }
    return { status: 'skipped', error: 'SMS is not set up' };
  }
  try {
    const body = new URLSearchParams({ To: to, Body: text });
    if (service) body.set('MessagingServiceSid', service);
    else body.set('From', from);

    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || `Twilio error ${res.status}`);
    return { status: 'sent', id: data.sid };
  } catch (err) {
    console.error('[sms] could not send:', err.message);
    return { status: 'failed', error: String(err.message).slice(0, 300) };
  }
}

const sendOtp = (to, code) =>
  to
    ? sendSms(to, `Your Markhor LuckDraw verification code is ${code}. It expires in 10 minutes. Do not share it with anyone.`)
    : { status: 'skipped', error: 'No phone number' };

module.exports = { sendSms, sendOtp };
