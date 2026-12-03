'use strict';

const crypto = require('crypto');
const mongoose = require('mongoose');
const Campaign = require('../models/Campaign');
const Draw = require('../models/Draw');
const Ticket = require('../models/Ticket');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { newOrderId } = require('../utils/format');
const { publicTicket } = require('../utils/serializers');
const drawService = require('../services/drawService');

/**
 * POST /api/campaigns/:id/tickets   { quantity }
 * Simulated checkout. Ticket numbers are reserved atomically (no overselling), then stored.
 */
exports.buy = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw new ApiError(404, 'Campaign not found');
  const quantity = Number(req.body.quantity);

  const campaign = await Campaign.findById(id);
  if (!campaign || campaign.status === 'draft') throw new ApiError(404, 'Campaign not found');
  if (campaign.status !== 'active' || campaign.endsAt <= new Date()) {
    throw new ApiError(409, 'Ticket sales for this draw are closed');
  }

  const owned = await Ticket.countDocuments({ campaign: id, user: req.user._id });
  if (owned + quantity > campaign.maxTicketsPerUser) {
    throw new ApiError(
      400,
      `Limit is ${campaign.maxTicketsPerUser} tickets per person (you already hold ${owned})`
    );
  }

  // Atomic reservation: increments ticketsSold only if capacity allows and sales are open.
  const reservation = await Campaign.reserveTickets(id, quantity);
  if (!reservation) throw new ApiError(409, 'Not enough tickets left, or sales have just closed');

  const { firstNumber, lastNumber } = reservation;
  const orderId = newOrderId(crypto);
  const docs = [];
  for (let n = firstNumber; n <= lastNumber; n += 1) {
    docs.push({
      campaign: campaign._id,
      user: req.user._id,
      number: n,
      code: Ticket.formatCode(n),
      orderId,
      pricePaid: campaign.ticketPrice,
      paymentStatus: 'simulated',
    });
  }

  let tickets = null;
  for (let attempt = 0; attempt < 2 && !tickets; attempt += 1) {
    try {
      tickets = await Ticket.insertMany(docs);
    } catch (err) {
      console.error(`[tickets] insert attempt ${attempt + 1} failed:`, err.message);
    }
  }

  if (!tickets) {
    // Release the reservation if nobody bought after us (keeps numbers 1..N contiguous).
    const released = await Campaign.findOneAndUpdate(
      { _id: id, ticketsSold: lastNumber },
      { $inc: { ticketsSold: -quantity } }
    );
    if (!released) {
      console.error(`[tickets] CRITICAL: numbers ${firstNumber}-${lastNumber} reserved but not stored for ${id}`);
    }
    throw new ApiError(500, 'Could not complete the purchase, please try again');
  }

  drawService.emitTicketsUpdate(reservation.campaign);

  res.status(201).json({
    order: {
      orderId,
      quantity,
      unitPrice: campaign.ticketPrice,
      total: quantity * campaign.ticketPrice,
      paymentStatus: 'simulated',
    },
    tickets: tickets.map(publicTicket),
    ticketsSold: reservation.campaign.ticketsSold,
    ticketsRemaining: Math.max(0, reservation.campaign.maxTickets - reservation.campaign.ticketsSold),
  });
});

/** GET /api/campaigns/:id/my-tickets */
exports.myTicketsForCampaign = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new ApiError(404, 'Campaign not found');
  const tickets = await Ticket.find({ campaign: req.params.id, user: req.user._id }).sort({ number: 1 });
  res.json({ tickets: tickets.map(publicTicket) });
});

/** GET /api/tickets/mine  (grouped by campaign) */
exports.mine = asyncHandler(async (req, res) => {
  const tickets = await Ticket.find({ user: req.user._id })
    .sort({ createdAt: -1 })
    .populate('campaign', 'title status endsAt ticketPrice');

  const draws = await Draw.find({ campaign: { $in: [...new Set(tickets.map((t) => String(t.campaign._id)))] } }).select(
    '_id campaign status'
  );
  const drawByCampaign = new Map(draws.map((d) => [String(d.campaign), d]));

  const groups = new Map();
  for (const t of tickets) {
    if (!t.campaign) continue;
    const key = String(t.campaign._id);
    if (!groups.has(key)) {
      const d = drawByCampaign.get(key);
      groups.set(key, {
        campaign: {
          id: key,
          title: t.campaign.title,
          status: t.campaign.status,
          endsAt: t.campaign.endsAt,
          drawId: d ? String(d._id) : null,
        },
        tickets: [],
      });
    }
    groups.get(key).tickets.push(publicTicket(t));
  }

  const result = [...groups.values()].map((g) => ({
    ...g,
    tickets: g.tickets.sort((a, b) => a.number - b.number),
    wins: g.tickets.filter((t) => t.isWinner).length,
  }));

  res.json({ groups: result });
});
