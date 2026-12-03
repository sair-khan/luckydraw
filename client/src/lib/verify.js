/**
 * Independent, in-browser verification of a LuckDraw result.
 *
 * This is a line-for-line port of server/src/utils/provablyFair.js using the Web Crypto API,
 * so a player's browser can check the draw WITHOUT trusting any server code:
 *   1. SHA256(serverSeed) must equal the serverHash published before the draw
 *   2. Re-running the winner selection with the public inputs must reproduce the winners
 */

export const ALGORITHM_VERSION = 'luckdraw-hmac-sha256-v1';

const encoder = new TextEncoder();

const toHex = (buffer) =>
  [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function sha256Hex(text) {
  return toHex(await crypto.subtle.digest('SHA-256', encoder.encode(text)));
}

async function hmacSha256(key, message) {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  return new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(message)));
}

class DeterministicRng {
  constructor(serverSeed, message) {
    this.serverSeed = serverSeed;
    this.message = message;
    this.blockIndex = 0;
    this.buffer = new Uint8Array(0);
    this.offset = 0;
  }

  async refill() {
    this.buffer = await hmacSha256(this.serverSeed, `${this.message}:${this.blockIndex}`);
    this.blockIndex += 1;
    this.offset = 0;
  }

  async nextUint32() {
    if (this.offset + 4 > this.buffer.length) await this.refill();
    const b = this.buffer;
    const o = this.offset;
    this.offset += 4;
    return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
  }

  async nextInt(max) {
    if (max === 1) return 0;
    const range = 0x100000000;
    const limit = range - (range % max);
    let value;
    do {
      value = await this.nextUint32();
    } while (value >= limit);
    return value % max;
  }
}

function expandPrizeSlots(prizes) {
  const sorted = [...prizes].sort((a, b) => a.tier - b.tier);
  const slots = [];
  for (const prize of sorted) {
    for (let i = 1; i <= prize.quantity; i += 1) {
      slots.push({ prizeTier: prize.tier, prizeName: prize.name, position: i });
    }
  }
  return slots;
}

export async function selectWinners({ serverSeed, publicEntropy, campaignId, totalTickets, prizes }) {
  const slots = expandPrizeSlots(prizes);
  if (slots.length === 0) throw new Error('No prizes to award');
  if (slots.length > totalTickets) throw new Error('Fewer tickets than prizes');

  const message = [ALGORITHM_VERSION, String(campaignId), String(totalTickets), String(publicEntropy)].join('|');
  const rng = new DeterministicRng(serverSeed, message);

  const swapped = new Map();
  const valueAt = (index) => (swapped.has(index) ? swapped.get(index) : index + 1);

  const results = [];
  for (let i = 0; i < slots.length; i += 1) {
    const j = i + (await rng.nextInt(totalTickets - i));
    const chosen = valueAt(j);
    swapped.set(j, valueAt(i));
    swapped.set(i, chosen);
    results.push({ ...slots[i], ticketNumber: chosen });
  }
  return results;
}

/**
 * @param data  the object returned by GET /api/campaigns/:id/verification
 * @param opts  { serverSeed?: string }  override the seed (to demonstrate tampering is detected)
 */
export async function verifyDrawInBrowser(data, opts = {}) {
  const serverSeed = (opts.serverSeed ?? data.serverSeed ?? '').trim();
  const checks = [];

  checks.push({
    id: 'algorithm',
    label: 'Algorithm version matches this verifier',
    ok: data.algorithmVersion === ALGORITHM_VERSION,
    detail: `${data.algorithmVersion || 'unknown'}`,
  });

  if (!serverSeed) {
    return { checks, complete: false, error: 'The server seed has not been revealed yet.' };
  }

  const computedHash = await sha256Hex(serverSeed);
  checks.push({
    id: 'commitment',
    label: 'SHA-256(serverSeed) equals the hash published before the draw',
    ok: computedHash === String(data.serverHash).toLowerCase(),
    detail: `computed ${computedHash}`,
  });

  if (!data.publicEntropy || data.totalTickets == null) {
    return { checks, complete: false, error: 'Draw inputs have not been locked yet.' };
  }

  let recomputed = [];
  try {
    recomputed = await selectWinners({
      serverSeed,
      publicEntropy: data.publicEntropy.value,
      campaignId: data.campaignId,
      totalTickets: data.totalTickets,
      prizes: data.prizes,
    });
  } catch (err) {
    checks.push({ id: 'recompute', label: 'Winners can be recomputed', ok: false, detail: err.message });
    return { checks, complete: true, recomputed };
  }

  const published = data.winners || [];
  const sameLength = published.length === recomputed.length;
  const sameWinners =
    sameLength &&
    recomputed.every(
      (r) =>
        published.some(
          (p) =>
            p.prizeTier === r.prizeTier && p.position === r.position && p.ticketNumber === r.ticketNumber
        )
    );

  checks.push({
    id: 'winners',
    label: `Recomputed winners match the published results (${recomputed.length} prizes)`,
    ok: published.length > 0 && sameWinners,
    detail: published.length === 0 ? 'Draw results are not published yet' : `${published.length} published`,
  });

  return { checks, complete: true, recomputed, allOk: checks.every((c) => c.ok) };
}
