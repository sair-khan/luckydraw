'use strict';

const crypto = require('crypto');

/**
 * TEST payment gateway for demonstrations. It never moves real money.
 * It imitates a real gateway: the "payment confirmation" is signed, and the signature
 * and amount are checked before any ticket is issued.
 *
 * Off by default. Enable with TEST_GATEWAY=true in server/.env. Always off in production.
 */
const secret = crypto.randomBytes(32); // new on every server start

const isEnabled = () => process.env.TEST_GATEWAY === 'true' && process.env.NODE_ENV !== 'production';

const canonical = (p) => JSON.stringify([p.gatewayRef, p.orderId, p.amount, p.currency, p.result]);

const sign = (payload) => crypto.createHmac('sha256', secret).update(canonical(payload)).digest('hex');

function verify(payload, signature) {
  const expected = Buffer.from(sign(payload), 'hex');
  const given = Buffer.from(String(signature || ''), 'hex');
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

/** What the pretend gateway would send to our server after the buyer pays. */
function createConfirmation(order, result) {
  const payload = {
    gatewayRef: `TEST-${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
    orderId: order.orderId,
    amount: order.currency.amount,
    currency: order.currency.code,
    result,
  };
  return { payload, signature: sign(payload) };
}

module.exports = { isEnabled, sign, verify, createConfirmation };
