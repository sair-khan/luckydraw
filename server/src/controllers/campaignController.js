'use strict';

const mongoose = require('mongoose');
const Campaign = require('../models/Campaign');
const Draw = require('../models/Draw');
const Ticket = require('../models/Ticket');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { publicCampaign, publicDraw } = require('../utils/serializers');
const drawService = require('../services/drawService');

const PUBLIC_STATUSES = ['active', 'sales_closed', 'live', 'completed'];

function assertId(id) {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(404, 'Campaign not found');
}

/** GET /api/campaigns?status=active */
exports.list = asyncHandler(async (req, res) => {
  const statuses =
    req.query.status && PUBLIC_STATUSES.includes(req.query.status) ? [req.query.status] : PUBLIC_STATUSES;

  const campaigns = await Campaign.find({ status: { $in: statuses } }).sort({ createdAt: -1 });
  const draws = await Draw.find({ campaign: { $in: campaigns.map((c) => c._id) } }).select('_id campaign status');
  const drawByCampaign = new Map(draws.map((d) => [String(d.campaign), d]));

  res.json({
    campaigns: campaigns.map((c) => {
      const d = drawByCampaign.get(String(c._id));
      return publicCampaign(c, { draw: d ? { id: String(d._id), status: d.status } : null });
    }),
  });
});

/** GET /api/campaigns/:id */
exports.get = asyncHandler(async (req, res) => {
  assertId(req.params.id);
  const campaign = await Campaign.findById(req.params.id);
  if (!campaign || campaign.status === 'draft') throw new ApiError(404, 'Campaign not found');

  const draw = await Draw.findOne({ campaign: campaign._id });
  const myTicketCount = req.user
    ? await Ticket.countDocuments({
        campaign: campaign._id,
        user: req.user._id,
        paymentStatus: { $ne: 'refunded' },
      })
    : 0;

  const summary = publicDraw(draw);
  res.json({
    campaign: publicCampaign(campaign),
    draw: draw ? { id: summary.id, status: summary.status } : null,
    winners: summary && summary.winners ? summary.winners : [],
    myTicketCount,
  });
});

/** GET /api/campaigns/:id/verification  (public: everything needed to verify the draw) */
exports.verification = asyncHandler(async (req, res) => {
  assertId(req.params.id);
  const exists = await Campaign.exists({ _id: req.params.id, status: { $ne: 'draft' } });
  if (!exists) throw new ApiError(404, 'Campaign not found');
  res.json({ verification: await drawService.getVerification(req.params.id) });
});
