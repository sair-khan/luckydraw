'use strict';

const dns = require('dns').promises;
const ApiError = require('./ApiError');

// Throw-away inbox services. Accounts made with these cannot be trusted or contacted.
const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com', 'guerrillamail.com', 'guerrillamail.net', 'guerrillamail.org', 'guerrillamail.biz',
  'guerrillamail.de', 'sharklasers.com', 'grr.la', 'spam4.me', '10minutemail.com', '10minutemail.net',
  'tempmail.com', 'temp-mail.org', 'temp-mail.io', 'tempail.com', 'tmpmail.org', 'tmpmail.net',
  'yopmail.com', 'yopmail.net', 'trashmail.com', 'trashmail.net', 'getnada.com', 'nada.email',
  'dispostable.com', 'throwawaymail.com', 'maildrop.cc', 'fakeinbox.com', 'mintemail.com',
  'mohmal.com', 'emailondeck.com', 'moakt.com', 'mailnesia.com', 'burnermail.io', 'mytemp.email',
  'discard.email', 'mailcatch.com', 'mail-temp.com', 'tempinbox.com', 'fakemail.net', 'minuteinbox.com',
]);

const lookup = (promise, ms) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'ETIMEOUT' })), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });

/** True when the domain can receive email. Only a definite "no such domain" counts as false. */
async function domainCanReceiveMail(domain) {
  try {
    const mx = await lookup(dns.resolveMx(domain), 4000);
    return mx.length > 0;
  } catch (err) {
    if (err.code === 'ENOTFOUND' || err.code === 'ENODATA') {
      try {
        // A domain with no MX record falls back to its address record.
        return (await lookup(dns.resolve4(domain), 4000)).length > 0;
      } catch (e2) {
        return !(e2.code === 'ENOTFOUND' || e2.code === 'ENODATA');
      }
    }
    return true; // DNS slow or unreachable: do not block a real person because of our own network
  }
}

/** Rejects throw-away addresses and domains that cannot receive email. */
async function assertDeliverableEmail(email) {
  const domain = String(email).split('@')[1] || '';
  if (!domain) throw new ApiError(400, 'Please enter a valid email address');
  if (DISPOSABLE_DOMAINS.has(domain.toLowerCase())) {
    throw new ApiError(400, 'Temporary email addresses are not allowed. Please use your real email.');
  }
  if (!(await domainCanReceiveMail(domain))) {
    throw new ApiError(400, 'That email domain cannot receive mail. Please check the address.');
  }
}

module.exports = { assertDeliverableEmail };
