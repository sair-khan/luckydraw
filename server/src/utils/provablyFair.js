'use strict';

/**
 * Provably Fair engine for LuckDraw.
 *
 * Protocol
 * --------
 * 1. COMMIT   (before ticket sales open / while they are running)
 *      serverSeed = 32 random bytes (hex)         -> kept secret
 *      serverHash = SHA256(serverSeed)            -> published on the campaign page
 *
 * 2. LOCK     (when sales close)
 *      The campaign freezes two public inputs that the admin could not know
 *      when the seed was committed:
 *        - totalTickets : number of tickets sold at close
 *        - publicEntropy: an external, unpredictable value (e.g. a drand beacon
 *                         round or a Bitcoin block hash published AFTER the commit)
 *
 * 3. DRAW     (deterministic - same inputs always give same winners)
 *      Winners are derived from HMAC-SHA256(serverSeed, message) used as a random
 *      byte stream, with rejection sampling (no modulo bias) and a partial
 *      Fisher-Yates shuffle, so every ticket is equally likely and no ticket can
 *      win twice.
 *
 * 4. REVEAL   (after the draw)
 *      serverSeed is published. Anyone can check:
 *        a) SHA256(serverSeed) === serverHash   (the seed was not changed)
 *        b) re-running selectWinners() with the public inputs gives the same winners
 *
 * Why this prevents rigging
 * -------------------------
 *  - The admin must pick serverSeed before publicEntropy exists, so they cannot
 *    grind seeds to favour a particular ticket.
 *  - Once serverHash is public, the admin cannot swap the seed afterwards.
 *  - publicEntropy comes from outside the system, so the server cannot choose it.
 */

const crypto = require('crypto');

const ALGORITHM_VERSION = 'luckdraw-hmac-sha256-v1';

// ---------------------------------------------------------------------------
// Hashing / commitment
// ---------------------------------------------------------------------------

function sha256(input) {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

function generateServerSeed() {
  return crypto.randomBytes(32).toString('hex');
}

/** Create a new commitment: keep serverSeed secret, publish serverHash. */
function createCommitment() {
  const serverSeed = generateServerSeed();
  return { serverSeed, serverHash: sha256(serverSeed) };
}

/** Constant-time check that SHA256(serverSeed) matches the published hash. */
function verifyCommitment(serverSeed, serverHash) {
  if (typeof serverSeed !== 'string' || typeof serverHash !== 'string') return false;
  const computed = Buffer.from(sha256(serverSeed), 'hex');
  let expected;
  try {
    expected = Buffer.from(serverHash.trim().toLowerCase(), 'hex');
  } catch {
    return false;
  }
  if (expected.length !== computed.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

// ---------------------------------------------------------------------------
// Deterministic random stream
// ---------------------------------------------------------------------------

/**
 * Deterministic byte stream: block_i = HMAC-SHA256(serverSeed, `${message}:${i}`).
 * nextInt(max) returns an unbiased integer in [0, max) via rejection sampling.
 */
class DeterministicRng {
  constructor(serverSeed, message) {
    this.serverSeed = serverSeed;
    this.message = message;
    this.blockIndex = 0;
    this.buffer = Buffer.alloc(0);
    this.offset = 0;
  }

  _refill() {
    const block = crypto
      .createHmac('sha256', this.serverSeed)
      .update(`${this.message}:${this.blockIndex}`)
      .digest();
    this.blockIndex += 1;
    this.buffer = block;
    this.offset = 0;
  }

  _nextUint32() {
    if (this.offset + 4 > this.buffer.length) this._refill();
    const value = this.buffer.readUInt32BE(this.offset);
    this.offset += 4;
    return value;
  }

  nextInt(max) {
    if (!Number.isInteger(max) || max <= 0 || max > 0xffffffff) {
      throw new RangeError(`nextInt: max must be an integer in [1, 2^32-1], got ${max}`);
    }
    if (max === 1) return 0;
    const range = 0x100000000; // 2^32
    const limit = range - (range % max); // largest multiple of max below 2^32
    let value;
    do {
      value = this._nextUint32();
    } while (value >= limit); // reject to avoid modulo bias
    return value % max;
  }
}

// ---------------------------------------------------------------------------
// Winner selection
// ---------------------------------------------------------------------------

function buildMessage({ campaignId, totalTickets, publicEntropy }) {
  return [ALGORITHM_VERSION, String(campaignId), String(totalTickets), String(publicEntropy)].join('|');
}

/**
 * Expand prize tiers into an ordered list of "slots", best prize first.
 * prizes: [{ tier, name, quantity }]
 */
function expandPrizeSlots(prizes) {
  const sorted = [...prizes].sort((a, b) => a.tier - b.tier);
  const slots = [];
  for (const prize of sorted) {
    for (let i = 1; i <= prize.quantity; i += 1) {
      slots.push({
        prizeTier: prize.tier,
        prizeName: prize.name,
        position: i, // 1..quantity inside the tier
      });
    }
  }
  return slots;
}

/**
 * Pick winning ticket numbers (1..totalTickets) and assign them to prize slots.
 * A ticket can win at most one prize. Uses a sparse partial Fisher-Yates so memory
 * is O(winners), not O(tickets).
 *
 * Returns [{ prizeTier, prizeName, position, ticketNumber }] (best prize first).
 */
function selectWinners({ serverSeed, publicEntropy, campaignId, totalTickets, prizes }) {
  if (!serverSeed) throw new Error('serverSeed is required');
  if (publicEntropy === undefined || publicEntropy === null || publicEntropy === '') {
    throw new Error('publicEntropy is required');
  }
  if (!Number.isInteger(totalTickets) || totalTickets < 1) {
    throw new Error('totalTickets must be a positive integer');
  }

  const slots = expandPrizeSlots(prizes);
  if (slots.length === 0) throw new Error('At least one prize is required');
  if (slots.length > totalTickets) {
    throw new Error(
      `Not enough tickets sold (${totalTickets}) to award ${slots.length} prizes`
    );
  }

  const rng = new DeterministicRng(
    serverSeed,
    buildMessage({ campaignId, totalTickets, publicEntropy })
  );

  // Virtual array [1..totalTickets]; only swapped positions are stored.
  const swapped = new Map();
  const valueAt = (index) => (swapped.has(index) ? swapped.get(index) : index + 1);

  const results = [];
  for (let i = 0; i < slots.length; i += 1) {
    const j = i + rng.nextInt(totalTickets - i);
    const chosen = valueAt(j);
    swapped.set(j, valueAt(i));
    swapped.set(i, chosen);
    results.push({ ...slots[i], ticketNumber: chosen });
  }
  return results;
}

// ---------------------------------------------------------------------------
// Public verification
// ---------------------------------------------------------------------------

/**
 * Full independent verification, used by the "Verify" tool in the UI and API.
 * Returns { commitmentValid, resultsValid, valid, recomputed }.
 */
function verifyDraw({
  serverSeed,
  serverHash,
  publicEntropy,
  campaignId,
  totalTickets,
  prizes,
  claimedResults,
}) {
  const commitmentValid = verifyCommitment(serverSeed, serverHash);

  let recomputed = [];
  let resultsValid = false;
  try {
    recomputed = selectWinners({ serverSeed, publicEntropy, campaignId, totalTickets, prizes });
    resultsValid =
      Array.isArray(claimedResults) &&
      claimedResults.length === recomputed.length &&
      recomputed.every(
        (expected, idx) =>
          claimedResults[idx].prizeTier === expected.prizeTier &&
          claimedResults[idx].position === expected.position &&
          claimedResults[idx].ticketNumber === expected.ticketNumber
      );
  } catch {
    resultsValid = false;
  }

  return { commitmentValid, resultsValid, valid: commitmentValid && resultsValid, recomputed };
}

module.exports = {
  ALGORITHM_VERSION,
  sha256,
  generateServerSeed,
  createCommitment,
  verifyCommitment,
  DeterministicRng,
  expandPrizeSlots,
  selectWinners,
  verifyDraw,
};
