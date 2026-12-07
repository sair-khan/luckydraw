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

// Browsers only provide crypto.subtle on https:// or localhost. When the site is opened some other
// way (for example http://192.168.x.x from a phone or another PC) it is missing and verification
// used to fail silently. This plain-JavaScript SHA-256 / HMAC gives identical results as a fallback.
const hasSubtle = () => typeof crypto !== 'undefined' && Boolean(crypto.subtle);

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
const rotr = (x, n) => (x >>> n) | (x << (32 - n));

function sha256Js(data) {
  const l = data.length;
  const padded = new Uint8Array(((l + 9 + 63) >> 6) << 6);
  padded.set(data);
  padded[l] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(l / 0x20000000));
  view.setUint32(padded.length - 4, (l << 3) >>> 0);
  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }
  const out = new Uint8Array(32);
  const ov = new DataView(out.buffer);
  h.forEach((v, i) => ov.setUint32(i * 4, v));
  return out;
}

function hmacSha256Js(keyBytes, msgBytes) {
  const key = keyBytes.length > 64 ? sha256Js(keyBytes) : keyBytes;
  const k = new Uint8Array(64);
  k.set(key);
  const inner = new Uint8Array(64 + msgBytes.length);
  const outer = new Uint8Array(64 + 32);
  for (let i = 0; i < 64; i += 1) {
    inner[i] = k[i] ^ 0x36;
    outer[i] = k[i] ^ 0x5c;
  }
  inner.set(msgBytes, 64);
  outer.set(sha256Js(inner), 64);
  return sha256Js(outer);
}

export async function sha256Hex(text) {
  if (!hasSubtle()) return toHex(sha256Js(encoder.encode(text)));
  return toHex(await crypto.subtle.digest('SHA-256', encoder.encode(text)));
}

async function hmacSha256(key, message) {
  if (!hasSubtle()) return hmacSha256Js(encoder.encode(key), encoder.encode(message));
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
  const allSlots = expandPrizeSlots(prizes);
  if (allSlots.length === 0) throw new Error('No prizes to award');
  if (!(totalTickets >= 1)) throw new Error('No tickets in this draw');
  // Fewer tickets than prizes: the best prizes are awarded first, one per ticket.
  const slots = allSlots.slice(0, totalTickets);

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
