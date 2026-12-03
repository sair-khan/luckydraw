'use strict';

/**
 * Public entropy for the provably fair draw.
 *
 * The value must be (1) unpredictable at the time the server seed was committed and
 * (2) outside the admin's control. We use, in order:
 *   1. drand "quicknet" randomness beacon  (https://drand.love)
 *   2. latest Bitcoin block hash           (blockstream.info)
 * If both are unreachable the request FAILS (admin retries) unless ENTROPY_ALLOW_LOCAL=true,
 * which is a development-only escape hatch and is labelled clearly in the stored data.
 */

const crypto = require('crypto');
const config = require('../config/env');
const ApiError = require('../utils/ApiError');

const TIMEOUT_MS = 6000;
const DRAND_CHAIN = '52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971';

async function getJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function getText(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.text()).trim();
}

async function fromDrand() {
  const urls = [
    'https://api.drand.sh/v2/beacons/quicknet/rounds/latest',
    `https://api.drand.sh/${DRAND_CHAIN}/public/latest`,
    `https://drand.cloudflare.com/${DRAND_CHAIN}/public/latest`,
  ];
  let lastError;
  for (const url of urls) {
    try {
      const beacon = await getJson(url);
      if (beacon && beacon.randomness && beacon.round) {
        return {
          source: 'drand:quicknet',
          reference: `round ${beacon.round}`,
          value: String(beacon.randomness),
        };
      }
      lastError = new Error('Unexpected drand response');
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('drand unavailable');
}

async function fromBitcoin() {
  const hash = await getText('https://blockstream.info/api/blocks/tip/hash');
  const height = await getText('https://blockstream.info/api/blocks/tip/height');
  if (!/^[0-9a-f]{64}$/i.test(hash)) throw new Error('Unexpected block hash');
  return { source: 'bitcoin:mainnet', reference: `block ${height}`, value: hash.toLowerCase() };
}

function fromLocal() {
  return {
    source: 'local-dev',
    reference: 'NOT TRUSTLESS - development only',
    value: crypto.randomBytes(32).toString('hex'),
  };
}

async function fetchPublicEntropy() {
  const errors = [];
  for (const [name, fn] of [
    ['drand', fromDrand],
    ['bitcoin', fromBitcoin],
  ]) {
    try {
      const entropy = await fn();
      return { ...entropy, fetchedAt: new Date() };
    } catch (err) {
      errors.push(`${name}: ${err.message}`);
    }
  }

  if (config.allowLocalEntropy) {
    console.warn(`[entropy] public sources unreachable (${errors.join('; ')}); using LOCAL entropy`);
    return { ...fromLocal(), fetchedAt: new Date() };
  }

  throw new ApiError(
    502,
    `Could not obtain public entropy (${errors.join('; ')}). Please retry in a moment.`
  );
}

module.exports = { fetchPublicEntropy };
