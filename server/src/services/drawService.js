'use strict';

/**
 * Draw lifecycle:
 *
 *   draft -> active -> sales_closed -> live -> completed        (or cancelled)
 *                 |         |
 *          lockSales()   startDraw()  -> runBroadcast() -> finalizeDraw()
 *
 * lockSales(): stops sales, freezes ticket count, fetches PUBLIC entropy (after the seed hash
 *              was already published, so the admin cannot grind a seed against it).
 * startDraw(): computes winners with the provably fair engine, then streams the show.
 * finalizeDraw(): marks winners, completes the campaign and REVEALS the server seed.
 */

const crypto = require('crypto');
const Campaign = require('../models/Campaign');
const Draw = require('../models/Draw');
const Ticket = require('../models/Ticket');
const pf = require('../utils/provablyFair');
const ApiError = require('../utils/ApiError');
const config = require('../config/env');
const { maskName } = require('../utils/format');
const { publicPrize } = require('../utils/serializers');
const { fetchPublicEntropy } = require('./entropyService');
const { getIO } = require('../sockets/io');

// drawId -> { status, phase, totalSlots, announced: [], current: null }
const liveStates = new Map();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const drawRoom = (drawId) => `draw:${drawId}`;

function emitToDraw(drawId, event, payload) {
  const io = getIO();
  if (io) io.to(drawRoom(drawId)).emit(event, payload);
}

function emitCampaignStatus(campaign, draw) {
  const io = getIO();
  if (!io) return;
  io.to(`campaign:${campaign._id}`).emit('campaign_status', {
    campaignId: String(campaign._id),
    status: campaign.status,
    drawId: draw ? String(draw._id) : null,
  });
}

function emitTicketsUpdate(campaign) {
  const io = getIO();
  if (!io) return;
  io.to(`campaign:${campaign._id}`).emit('tickets_update', {
    campaignId: String(campaign._id),
    ticketsSold: campaign.ticketsSold,
    ticketsRemaining: Math.max(0, campaign.maxTickets - campaign.ticketsSold),
  });
}

const winnerPayload = (w, slotIndex) => ({
  slotIndex,
  prizeTier: w.prizeTier,
  prizeName: w.prizeName,
  position: w.position,
  ticketNumber: w.ticketNumber,
  ticketCode: w.ticketCode,
  winnerName: w.winnerDisplayName,
});

// ---------------------------------------------------------------------------
// 1. Close sales + lock public inputs
// ---------------------------------------------------------------------------
async function lockSales(campaignId) {
  let campaign = await Campaign.findOneAndUpdate(
    { _id: campaignId, status: 'active' },
    { $set: { status: 'sales_closed' } },
    { new: true }
  );

  if (!campaign) {
    // Allow a retry when sales were closed but the entropy fetch failed earlier.
    campaign = await Campaign.findById(campaignId);
    if (!campaign) throw new ApiError(404, 'Campaign not found');
    if (campaign.status !== 'sales_closed') {
      throw new ApiError(409, `Cannot close sales while the campaign is "${campaign.status}"`);
    }
    if (campaign.fairness && campaign.fairness.publicEntropy && campaign.fairness.publicEntropy.value) {
      throw new ApiError(409, 'Sales are already closed and the draw inputs are locked');
    }
  }

  // Integrity: every reserved ticket number must exist as a ticket (numbers are 1..N).
  const ticketCount = await Ticket.countDocuments({ campaign: campaign._id });
  if (ticketCount !== campaign.ticketsSold) {
    throw new ApiError(
      500,
      `Ticket integrity check failed (counter ${campaign.ticketsSold} vs ${ticketCount} stored tickets)`
    );
  }

  const entropy = await fetchPublicEntropy();

  // Only lock if sales are still closed (the admin may have reopened them meanwhile).
  campaign = await Campaign.findOneAndUpdate(
    { _id: campaign._id, status: 'sales_closed' },
    {
      $set: {
        'fairness.ticketsAtClose': ticketCount,
        'fairness.publicEntropy': entropy,
        'fairness.algorithmVersion': pf.ALGORITHM_VERSION,
      },
    },
    { new: true }
  );
  if (!campaign) throw new ApiError(409, 'Sales were reopened while the draw inputs were being locked');

  const draw = await Draw.findOneAndUpdate(
    { campaign: campaign._id },
    {
      $set: {
        totalTickets: ticketCount,
        publicEntropy: entropy.value,
        algorithmVersion: pf.ALGORITHM_VERSION,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  emitCampaignStatus(campaign, draw);
  return { campaign, draw };
}

// ---------------------------------------------------------------------------
// 1b. Reopen sales (only before the draw has started)
// ---------------------------------------------------------------------------
async function reopenSales(campaignId, newEndsAt) {
  const existing = await Campaign.findById(campaignId);
  if (!existing) throw new ApiError(404, 'Campaign not found');
  if (existing.status !== 'sales_closed') {
    throw new ApiError(409, `Cannot reopen sales while the campaign is "${existing.status}"`);
  }

  const endsAt = newEndsAt || existing.endsAt;
  if (Number.isNaN(endsAt.getTime()) || endsAt <= new Date()) {
    throw new ApiError(400, 'Choose a new end time in the future to reopen sales');
  }

  const wasLocked = Boolean(existing.fairness?.publicEntropy?.value);

  // The old locked inputs are discarded; closing sales again locks fresh ones.
  const campaign = await Campaign.findOneAndUpdate(
    { _id: campaignId, status: 'sales_closed' },
    {
      $set: { status: 'active', endsAt },
      $unset: {
        'fairness.ticketsAtClose': 1,
        'fairness.publicEntropy': 1,
        'fairness.algorithmVersion': 1,
      },
      $inc: { 'fairness.reopenCount': wasLocked ? 1 : 0 },
    },
    { new: true }
  );
  if (!campaign) throw new ApiError(409, 'The campaign status changed. Refresh the page and try again.');

  await Draw.deleteOne({ campaign: campaign._id, status: 'scheduled' });

  emitCampaignStatus(campaign, null);
  emitTicketsUpdate(campaign);
  return { campaign };
}

// ---------------------------------------------------------------------------
// 2. Start the draw
// ---------------------------------------------------------------------------
async function startDraw(campaignId) {
  const campaign = await Campaign.findOneAndUpdate(
    {
      _id: campaignId,
      status: 'sales_closed',
      'fairness.publicEntropy.value': { $exists: true, $ne: null },
    },
    { $set: { status: 'live' } },
    { new: true }
  ).select('+fairness.serverSeed');

  if (!campaign) {
    const existing = await Campaign.findById(campaignId);
    if (!existing) throw new ApiError(404, 'Campaign not found');
    if (existing.status === 'sales_closed') {
      throw new ApiError(409, 'Draw inputs are not locked yet. Close sales again to fetch public entropy.');
    }
    throw new ApiError(409, `Cannot start the draw while the campaign is "${existing.status}"`);
  }

  const revert = () => Campaign.findByIdAndUpdate(campaignId, { $set: { status: 'sales_closed' } });

  let winners;
  try {
    if (!campaign.fairness.ticketsAtClose) {
      throw new Error('No tickets have been sold. Reopen sales before starting the draw.');
    }
    winners = pf.selectWinners({
      serverSeed: campaign.fairness.serverSeed,
      publicEntropy: campaign.fairness.publicEntropy.value,
      campaignId: String(campaign._id),
      totalTickets: campaign.fairness.ticketsAtClose,
      prizes: campaign.prizes.map((p) => ({ tier: p.tier, name: p.name, quantity: p.quantity })),
    });
  } catch (err) {
    await revert();
    throw new ApiError(400, err.message);
  }

  const tickets = await Ticket.find({
    campaign: campaign._id,
    number: { $in: winners.map((w) => w.ticketNumber) },
  }).populate('user', 'name');
  const byNumber = new Map(tickets.map((t) => [t.number, t]));

  if (winners.some((w) => !byNumber.has(w.ticketNumber) || !byNumber.get(w.ticketNumber).user)) {
    await revert();
    throw new ApiError(500, 'Integrity error: a winning ticket number has no ticket record');
  }

  const records = winners.map((w) => {
    const ticket = byNumber.get(w.ticketNumber);
    return {
      prizeTier: w.prizeTier,
      prizeName: w.prizeName,
      position: w.position,
      ticketNumber: w.ticketNumber,
      ticketCode: ticket.code,
      user: ticket.user._id,
      winnerDisplayName: maskName(ticket.user.name),
    };
  });

  const draw = await Draw.findOneAndUpdate(
    { campaign: campaign._id },
    {
      $set: {
        status: 'live',
        startedAt: new Date(),
        winners: records,
        totalTickets: campaign.fairness.ticketsAtClose,
        publicEntropy: campaign.fairness.publicEntropy.value,
        algorithmVersion: pf.ALGORITHM_VERSION,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  emitCampaignStatus(campaign, draw);

  // Fire and forget: the show runs in the background while the admin request returns.
  runBroadcast(draw._id).catch((err) => console.error('[draw] broadcast failed', err));

  return { campaign, draw };
}

// ---------------------------------------------------------------------------
// 3. Live show
// ---------------------------------------------------------------------------
function spinDurationMs(prize, quantityInTier, minTier) {
  const base = prize.prizeTier === minTier ? 9000 : quantityInTier > 5 ? 1800 : 3500;
  return Math.round(base * config.drawSpeed);
}

async function spin(drawId, slotIndex, totalTickets, durationMs) {
  const started = Date.now();
  while (Date.now() - started < durationMs) {
    const t = (Date.now() - started) / durationMs; // 0..1
    emitToDraw(drawId, 'draw_tick', {
      drawId: String(drawId),
      slotIndex,
      number: crypto.randomInt(1, totalTickets + 1), // cosmetic only, not the result
      final: false,
    });
    const interval = (50 + 300 * t * t * t) * Math.max(config.drawSpeed, 0.2);
    await sleep(interval);
  }
}

async function runBroadcast(drawId) {
  const draw = await Draw.findById(drawId);
  if (!draw) return;

  // Reveal order: smallest prize first, grand prize last (maximum suspense).
  const slots = [...draw.winners].reverse();
  const minTier = Math.min(...slots.map((s) => s.prizeTier));
  const tierQuantity = new Map();
  slots.forEach((s) => tierQuantity.set(s.prizeTier, (tierQuantity.get(s.prizeTier) || 0) + 1));

  const state = {
    status: 'live',
    phase: 'countdown',
    totalSlots: slots.length,
    announced: [],
    current: null,
  };
  liveStates.set(String(drawId), state);

  try {
    emitToDraw(drawId, 'draw_started', {
      drawId: String(drawId),
      totalSlots: slots.length,
      totalTickets: draw.totalTickets,
    });

    for (let n = 5; n >= 1; n -= 1) {
      emitToDraw(drawId, 'draw_countdown', { drawId: String(drawId), seconds: n });
      await sleep(Math.round(1000 * Math.min(config.drawSpeed, 1)));
    }

    state.phase = 'spinning';

    for (let i = 0; i < slots.length; i += 1) {
      const slot = slots[i];
      state.current = {
        slotIndex: i,
        prizeTier: slot.prizeTier,
        prizeName: slot.prizeName,
        position: slot.position,
      };
      emitToDraw(drawId, 'draw_slot_start', { drawId: String(drawId), ...state.current, totalSlots: slots.length });

      await spin(drawId, i, draw.totalTickets, spinDurationMs(slot, tierQuantity.get(slot.prizeTier), minTier));

      emitToDraw(drawId, 'draw_tick', {
        drawId: String(drawId),
        slotIndex: i,
        number: slot.ticketNumber,
        final: true,
      });
      const payload = winnerPayload(slot, i);
      state.announced.push(payload);
      state.current = null;
      emitToDraw(drawId, 'draw_winner', { drawId: String(drawId), ...payload });

      await sleep(Math.round((slot.prizeTier === minTier ? 2500 : 1200) * config.drawSpeed));
    }
  } catch (err) {
    console.error('[draw] show interrupted, finalizing immediately', err);
  }

  await finalizeDraw(draw);
  state.status = 'completed';
  state.phase = 'completed';

  const verification = await getVerification(draw.campaign);
  emitToDraw(drawId, 'draw_complete', { drawId: String(drawId), verification });

  setTimeout(() => liveStates.delete(String(drawId)), 10 * 60 * 1000).unref();
}

// ---------------------------------------------------------------------------
// 4. Finalize + reveal
// ---------------------------------------------------------------------------
async function finalizeDraw(draw) {
  const numbers = draw.winners.map((w) => w.ticketNumber);
  await Ticket.updateMany({ campaign: draw.campaign, number: { $in: numbers } }, { $set: { isWinner: true } });

  draw.status = 'completed';
  draw.completedAt = new Date();
  await draw.save();

  const campaign = await Campaign.findByIdAndUpdate(
    draw.campaign,
    { $set: { status: 'completed', 'fairness.seedRevealed': true, 'fairness.revealedAt': new Date() } },
    { new: true }
  );
  if (campaign) emitCampaignStatus(campaign, draw);
}

/** On boot: any draw left "live" by a crash is finalized without the animation. */
async function recoverStuckDraws() {
  const stuck = await Draw.find({ status: 'live' });
  for (const draw of stuck) {
    console.warn(`[draw] recovering interrupted draw ${draw._id}`);
    await finalizeDraw(draw);
  }
}

// ---------------------------------------------------------------------------
// 5. Read models
// ---------------------------------------------------------------------------
/** State sent to someone joining the live room (also used for late joiners). */
async function getSnapshot(draw) {
  const live = liveStates.get(String(draw._id));
  if (live) {
    return {
      status: live.status,
      phase: live.phase,
      totalSlots: live.totalSlots,
      totalTickets: draw.totalTickets,
      announced: live.announced,
      current: live.current,
    };
  }
  if (draw.status === 'completed') {
    const slots = [...draw.winners].reverse();
    return {
      status: 'completed',
      phase: 'completed',
      totalSlots: slots.length,
      totalTickets: draw.totalTickets,
      announced: slots.map((w, i) => winnerPayload(w, i)),
      current: null,
    };
  }
  return {
    status: draw.status,
    phase: draw.status === 'live' ? 'countdown' : 'lobby',
    totalSlots: draw.winners.length,
    totalTickets: draw.totalTickets,
    announced: [],
    current: null,
  };
}

/** Everything needed to independently verify a campaign's draw. Seed only after the reveal. */
async function getVerification(campaignId) {
  const campaign = await Campaign.findById(campaignId).select('+fairness.serverSeed');
  if (!campaign) throw new ApiError(404, 'Campaign not found');
  const draw = await Draw.findOne({ campaign: campaign._id });

  const f = campaign.fairness || {};
  const revealed = Boolean(f.seedRevealed);
  const entropy = f.publicEntropy && f.publicEntropy.value ? f.publicEntropy : null;

  return {
    campaignId: String(campaign._id),
    title: campaign.title,
    status: campaign.status,
    algorithmVersion: f.algorithmVersion || pf.ALGORITHM_VERSION,
    serverHash: f.serverHash,
    seedRevealed: revealed,
    serverSeed: revealed ? f.serverSeed : null,
    publicEntropy: entropy
      ? { source: entropy.source, reference: entropy.reference, value: entropy.value }
      : null,
    totalTickets: f.ticketsAtClose ?? null,
    prizes: campaign.prizes.map(publicPrize),
    winners:
      draw && draw.status === 'completed'
        ? draw.winners.map((w) => ({
            prizeTier: w.prizeTier,
            prizeName: w.prizeName,
            position: w.position,
            ticketNumber: w.ticketNumber,
            ticketCode: w.ticketCode,
            winnerName: w.winnerDisplayName,
          }))
        : [],
  };
}

module.exports = {
  lockSales,
  reopenSales,
  startDraw,
  recoverStuckDraws,
  getSnapshot,
  getVerification,
  emitCampaignStatus,
  emitTicketsUpdate,
};
