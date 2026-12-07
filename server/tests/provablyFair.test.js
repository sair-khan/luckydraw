'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const pf = require('../src/utils/provablyFair');

const prizes = [
  { tier: 1, name: 'Car', quantity: 1 },
  { tier: 2, name: 'Smartphone', quantity: 10 },
  { tier: 3, name: 'Smartwatch', quantity: 20 },
];
const base = {
  publicEntropy: 'drand:quicknet:round-123456:abcdef0123456789',
  campaignId: '665f1c2e8f1b2a0012345678',
  totalTickets: 500,
  prizes,
};

test('commitment: hash matches seed and rejects tampering', () => {
  const { serverSeed, serverHash } = pf.createCommitment();
  assert.equal(serverSeed.length, 64);
  assert.equal(serverHash, pf.sha256(serverSeed));
  assert.equal(pf.verifyCommitment(serverSeed, serverHash), true);
  assert.equal(pf.verifyCommitment(serverSeed + '0', serverHash), false);
  assert.equal(pf.verifyCommitment(serverSeed, 'zz'), false);
});

test('selectWinners is deterministic for identical inputs', () => {
  const { serverSeed } = pf.createCommitment();
  const a = pf.selectWinners({ serverSeed, ...base });
  const b = pf.selectWinners({ serverSeed, ...base });
  assert.deepEqual(a, b);
});

test('selectWinners returns unique, in-range tickets and the right count', () => {
  const { serverSeed } = pf.createCommitment();
  const winners = pf.selectWinners({ serverSeed, ...base });
  assert.equal(winners.length, 31);
  const numbers = winners.map((w) => w.ticketNumber);
  assert.equal(new Set(numbers).size, numbers.length, 'no ticket may win twice');
  for (const n of numbers) assert.ok(n >= 1 && n <= base.totalTickets);
  assert.equal(winners[0].prizeTier, 1);
  assert.equal(winners.filter((w) => w.prizeTier === 2).length, 10);
});

test('changing entropy or seed changes the result', () => {
  const seedA = pf.createCommitment().serverSeed;
  const seedB = pf.createCommitment().serverSeed;
  const a = pf.selectWinners({ serverSeed: seedA, ...base });
  const b = pf.selectWinners({ serverSeed: seedB, ...base });
  const c = pf.selectWinners({ serverSeed: seedA, ...base, publicEntropy: 'other' });
  assert.notDeepEqual(a, b);
  assert.notDeepEqual(a, c);
});

test('can award a prize to every ticket, and awards the best prizes when tickets are fewer', () => {
  const { serverSeed } = pf.createCommitment();
  const all = pf.selectWinners({
    serverSeed,
    ...base,
    totalTickets: 31,
  });
  assert.equal(new Set(all.map((w) => w.ticketNumber)).size, 31);
  const fewer = pf.selectWinners({ serverSeed, ...base, totalTickets: 5 });
  assert.equal(fewer.length, 5);
  assert.equal(new Set(fewer.map((w) => w.ticketNumber)).size, 5);
  assert.equal(fewer[0].prizeTier, 1);
  assert.throws(() => pf.selectWinners({ serverSeed, ...base, totalTickets: 0 }), /positive integer/);
});

test('distribution sanity: first prize is roughly uniform across tickets', () => {
  const tickets = 10;
  const runs = 5000;
  const counts = new Array(tickets + 1).fill(0);
  for (let i = 0; i < runs; i += 1) {
    const [first] = pf.selectWinners({
      serverSeed: pf.generateServerSeed(),
      publicEntropy: 'x',
      campaignId: 'c',
      totalTickets: tickets,
      prizes: [{ tier: 1, name: 'P', quantity: 1 }],
    });
    counts[first.ticketNumber] += 1;
  }
  const expected = runs / tickets;
  for (let n = 1; n <= tickets; n += 1) {
    assert.ok(Math.abs(counts[n] - expected) < expected * 0.25, `ticket ${n} count ${counts[n]}`);
  }
});

test('verifyDraw accepts genuine results and rejects forged ones', () => {
  const { serverSeed, serverHash } = pf.createCommitment();
  const claimedResults = pf.selectWinners({ serverSeed, ...base });

  const ok = pf.verifyDraw({ serverSeed, serverHash, ...base, claimedResults });
  assert.equal(ok.valid, true);

  const forged = claimedResults.map((w, i) => (i === 0 ? { ...w, ticketNumber: w.ticketNumber % 500 + 1 } : w));
  const bad = pf.verifyDraw({ serverSeed, serverHash, ...base, claimedResults: forged });
  assert.equal(bad.commitmentValid, true);
  assert.equal(bad.resultsValid, false);

  const swapped = pf.verifyDraw({
    serverSeed: pf.generateServerSeed(),
    serverHash,
    ...base,
    claimedResults,
  });
  assert.equal(swapped.commitmentValid, false);
  assert.equal(swapped.valid, false);
});
