'use strict';

/**
 * Sends ONE test message so you can see exactly what works and what fails.
 *
 *   npm run test:message -- status
 *   npm run test:message -- sms +923001234567
 *   npm run test:message -- whatsapp +923001234567
 *   npm run test:message -- email you@example.com
 */

require('dotenv').config();

const wa = require('../services/whatsappService');
const sms = require('../services/smsService');
const { sendOtpEmailResult, isMailConfigured } = require('../services/notificationService');

const set = (name) => Boolean(process.env[name] && String(process.env[name]).trim());
const mark = (ok) => (ok ? 'OK     ' : 'MISSING');

function status() {
  const provider = String(process.env.WHATSAPP_PROVIDER || 'off').toLowerCase();
  console.log('\nWhat is set in server/.env (values are never printed):\n');
  console.log(`Email      ${mark(isMailConfigured())} SMTP_HOST, SMTP_USER, SMTP_PASS`);
  console.log(
    `WhatsApp   ${mark(provider === 'twilio' && set('TWILIO_ACCOUNT_SID') && set('TWILIO_AUTH_TOKEN') && set('TWILIO_WHATSAPP_FROM'))} ` +
      `WHATSAPP_PROVIDER=twilio (now: "${provider}"), TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_WHATSAPP_FROM`
  );
  console.log(
    `SMS        ${mark(set('TWILIO_ACCOUNT_SID') && set('TWILIO_AUTH_TOKEN') && (set('TWILIO_SMS_FROM') || set('TWILIO_MESSAGING_SERVICE_SID')))} ` +
      'TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_SMS_FROM (or TWILIO_MESSAGING_SERVICE_SID)'
  );
  console.log('');
}

async function main() {
  const [channel, target] = process.argv.slice(2);
  status();
  if (!channel || channel === 'status') return;
  if (!target) {
    console.log('Add the number or email at the end, for example: npm run test:message -- sms +923001234567');
    return;
  }

  const code = '123456';
  let result;
  if (channel === 'email') {
    result = await sendOtpEmailResult(target, 'Test', code);
  } else {
    const number = wa.normalizeNumber(target);
    if (!number) {
      console.log(`"${target}" is not a valid number. Use the country code, for example +923001234567`);
      return;
    }
    if (channel === 'sms') result = await sms.sendOtp(number, code);
    else if (channel === 'whatsapp') result = await wa.sendOtp(number, code);
    else {
      console.log('Channel must be: status, sms, whatsapp or email');
      return;
    }
  }

  if (result.status === 'sent') console.log(`RESULT: sent to ${target}. Check the phone / inbox (the test code is ${code}).`);
  else console.log(`RESULT: NOT sent (${result.status}). Reason: ${result.error}`);
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  }
);
