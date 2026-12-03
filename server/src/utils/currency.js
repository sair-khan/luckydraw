'use strict';

/**
 * Currency helpers.
 *
 * Exchange rates are stored on the Setting document as "units of currency X per 1 unit of the
 * base currency" (the base currency has rate 1). So converting between any two currencies is:
 *      amount / rate[from] * rate[to]
 */

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

function rateOf(settings, code) {
  const c = String(code || '').toUpperCase();
  if (!c) return null;
  if (c === String(settings.baseCurrency).toUpperCase()) return 1;
  const found = (settings.currencies || []).find((x) => String(x.code).toUpperCase() === c);
  return found && Number(found.rate) > 0 ? Number(found.rate) : null;
}

/** Convert `amount` from one currency to another using the admin-managed rates. */
function convert(amount, from, to, settings) {
  const value = Number(amount) || 0;
  const f = String(from || settings.baseCurrency).toUpperCase();
  const t = String(to || settings.baseCurrency).toUpperCase();
  if (f === t) return value;
  const rf = rateOf(settings, f);
  const rt = rateOf(settings, t);
  if (!rf) throw new Error(`No exchange rate is set for ${f}`);
  if (!rt) throw new Error(`No exchange rate is set for ${t}`);
  return (value / rf) * rt;
}

module.exports = { round2, rateOf, convert };
