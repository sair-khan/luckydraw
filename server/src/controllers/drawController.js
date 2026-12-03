'use strict';

const mongoose = require('mongoose');
const Campaign = require('../models/Campaign');
const Draw = require('../models/Draw');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { publicCampaign, publicDraw } = require('../utils/serializers');
const drawService = require('../services/drawService');

/** GET /api/draws/:drawId  (public summary; winners only after the draw is completed) */
exports.get = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.drawId)) throw new ApiError(404, 'Draw not found');
  const draw = await Draw.findById(req.params.drawId);
  if (!draw) throw new ApiError(404, 'Draw not found');
  const campaign = await Campaign.findById(draw.campaign);
  res.json({ draw: publicDraw(draw), campaign: campaign ? publicCampaign(campaign) : null });
});

/**
 * GET /api/draws/:drawId/live
 * Gatekeeper endpoint: authenticate + requireTicketHolder run before this handler, so only
 * people who bought a ticket for this campaign get the room details.
 */
exports.live = asyncHandler(async (req, res) => {
  const draw = req.draw;
  const campaign = await Campaign.findById(draw.campaign);
  const snapshot = await drawService.getSnapshot(draw);

  res.json({
    allowed: true,
    draw: publicDraw(draw) && {
      id: String(draw._id),
      status: draw.status,
      totalTickets: draw.totalTickets,
    },
    campaign: campaign ? publicCampaign(campaign) : null,
    myTickets: req.myTickets.map((t) => ({ number: t.number, code: t.code })),
    snapshot,
  });
});
