'use strict';

const mongoose = require('mongoose');
const Campaign = require('../models/Campaign');
const Draw = require('../models/Draw');
const Ticket = require('../models/Ticket');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { adminCampaign } = require('../utils/serializers');
const analytics = require('../services/analyticsService');
const drawService = require('../services/drawService');
const { logActivity } = require('../utils/activity');

function assertId(id) {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(404, 'Campaign not found');
}

async function loadCampaign(id) {
  assertId(id);
  const campaign = await Campaign.findById(id);
  if (!campaign) throw new ApiError(404, 'Campaign not found');
  return campaign;
}

const drawRef = (d) => (d ? { id: String(d._id), status: d.status } : null);

/** Copy only the fields an admin is allowed to set, with proper types. */
// Prize pictures: a web address, or a small picture sent from the admin's gallery (shrunk by the browser).
const MAX_IMAGE_CHARS = 600000;
function cleanImage(value) {
  const v = String(value || '').trim();
  if (!v) return undefined;
  if (v.length > MAX_IMAGE_CHARS) throw new ApiError(400, 'A prize picture is too large. Please choose a smaller image.');
  if (!/^(https?:\/\/|data:image\/(jpeg|png|webp|gif);base64,)/i.test(v)) {
    throw new ApiError(400, 'A prize picture must be an image file or an image link.');
  }
  return v;
}

function pickInput(body) {
  const out = {};
  const copy = (key, cast = (v) => v) => {
    if (body[key] !== undefined && body[key] !== null && body[key] !== '') out[key] = cast(body[key]);
  };
  copy('title', String);
  copy('description', String);
  copy('bannerUrl', String);
  copy('ticketPrice', Number);
  copy('maxTickets', Number);
  copy('maxTicketsPerUser', Number);
  copy('endsAt', (v) => new Date(v));
  if (Array.isArray(body.prizes)) {
    out.prizes = body.prizes.map((p) => ({
      tier: Number(p.tier),
      name: String(p.name || '').trim(),
      description: p.description ? String(p.description) : undefined,
      quantity: Number(p.quantity),
      costPerUnit: Number(p.costPerUnit),
      imageUrl: cleanImage(p.imageUrl),
    }));
  }
  if (out.endsAt && Number.isNaN(out.endsAt.getTime())) throw new ApiError(400, 'endsAt is not a valid date');
  return out;
}

// ---------------------------------------------------------------------------
// Dashboard + listing
// ---------------------------------------------------------------------------
exports.overview = asyncHandler(async (_req, res) => {
  res.json(await analytics.getOverview());
});

/** GET /api/admin/trends?days=7|30|90&tz=Asia/Karachi - sales up/down over time, site-wide and per draw. */
exports.trends = asyncHandler(async (req, res) => {
  res.json(
    await analytics.getTrends({
      days: Number(req.query.days) || 30,
      tz: req.query.tz ? String(req.query.tz) : 'UTC',
    })
  );
});

exports.list = asyncHandler(async (_req, res) => {
  const campaigns = await Campaign.find().sort({ createdAt: -1 });
  const draws = await Draw.find({ campaign: { $in: campaigns.map((c) => c._id) } }).select('_id campaign status');
  const byCampaign = new Map(draws.map((d) => [String(d.campaign), d]));
  res.json({
    campaigns: campaigns.map((c) => adminCampaign(c, { draw: drawRef(byCampaign.get(String(c._id))) })),
  });
});

exports.get = asyncHandler(async (req, res) => {
  const campaign = await loadCampaign(req.params.id);
  const [financials, draw] = await Promise.all([
    analytics.getCampaignFinancials(campaign._id),
    Draw.findOne({ campaign: campaign._id }),
  ]);
  res.json({ campaign: adminCampaign(campaign, { draw: drawRef(draw) }), financials });
});

exports.financials = asyncHandler(async (req, res) => {
  const campaign = await loadCampaign(req.params.id);
  res.json({ financials: await analytics.getCampaignFinancials(campaign._id) });
});

// ---------------------------------------------------------------------------
// CRUD
// ---------------------------------------------------------------------------
exports.create = asyncHandler(async (req, res) => {
  const input = pickInput(req.body);
  // Creating the campaign also commits the provably fair seed (see Campaign model).
  const campaign = await Campaign.create({ ...input, status: 'draft', createdBy: req.user._id });
  res.status(201).json({ campaign: adminCampaign(campaign) });
});

exports.update = asyncHandler(async (req, res) => {
  const campaign = await loadCampaign(req.params.id);
  const input = pickInput(req.body);

  if (campaign.status === 'draft') {
    campaign.set(input);
  } else if (campaign.status === 'active') {
    // After publishing, money-affecting fields are frozen so players can trust the rules.
    const allowed = {};
    ['title', 'description', 'bannerUrl', 'maxTicketsPerUser'].forEach((k) => {
      if (input[k] !== undefined) allowed[k] = input[k];
    });
    if (input.endsAt) {
      if (input.endsAt <= campaign.endsAt) {
        throw new ApiError(400, 'After publishing, the end time can only be extended');
      }
      allowed.endsAt = input.endsAt;
    }
    campaign.set(allowed);
  } else {
    throw new ApiError(409, `A ${campaign.status} campaign can no longer be edited`);
  }

  await campaign.save();
  res.json({ campaign: adminCampaign(campaign) });
});

exports.remove = asyncHandler(async (req, res) => {
  const campaign = await loadCampaign(req.params.id);
  if (campaign.status !== 'draft') throw new ApiError(409, 'Only draft campaigns can be deleted');
  await campaign.deleteOne();
  res.json({ success: true });
});

// ---------------------------------------------------------------------------
// Lifecycle actions
// ---------------------------------------------------------------------------
exports.publish = asyncHandler(async (req, res) => {
  assertId(req.params.id);
  const campaign = await Campaign.findOneAndUpdate(
    { _id: req.params.id, status: 'draft', endsAt: { $gt: new Date() } },
    { $set: { status: 'active' } },
    { new: true }
  );
  if (!campaign) {
    const existing = await loadCampaign(req.params.id);
    if (existing.status !== 'draft') throw new ApiError(409, `Campaign is already "${existing.status}"`);
    throw new ApiError(400, 'The end time must be in the future before publishing');
  }
  drawService.emitCampaignStatus(campaign, null);
  res.json({ campaign: adminCampaign(campaign) });
});

exports.closeSales = asyncHandler(async (req, res) => {
  await loadCampaign(req.params.id);
  const { campaign, draw } = await drawService.lockSales(req.params.id);
  res.json({ campaign: adminCampaign(campaign, { draw: drawRef(draw) }) });
});

exports.reopenSales = asyncHandler(async (req, res) => {
  await loadCampaign(req.params.id);
  const endsAt = req.body && req.body.endsAt ? new Date(req.body.endsAt) : null;
  const { campaign } = await drawService.reopenSales(req.params.id, endsAt);
  await logActivity(req, 'campaign.reopen_sales', 'campaign', campaign._id, `Reopened sales for "${campaign.title}"`);
  res.json({ campaign: adminCampaign(campaign) });
});

exports.startDraw = asyncHandler(async (req, res) => {
  await loadCampaign(req.params.id);
  const { campaign, draw } = await drawService.startDraw(req.params.id);
  res.json({ campaign: adminCampaign(campaign, { draw: drawRef(draw) }) });
});

exports.cancel = asyncHandler(async (req, res) => {
  assertId(req.params.id);
  // Anti-abort rule: once the public entropy is locked the winners are mathematically fixed (the
  // host knows the seed and can see the entropy). Allowing a cancel after that point would let a
  // host abort a draw whose outcome they dislike, so the draw must go ahead.
  const campaign = await Campaign.findOneAndUpdate(
    {
      _id: req.params.id,
      $or: [
        { status: { $in: ['draft', 'active'] } },
        { status: 'sales_closed', 'fairness.publicEntropy.value': { $exists: false } },
      ],
    },
    { $set: { status: 'cancelled' } },
    { new: true }
  );
  if (!campaign) {
    const existing = await loadCampaign(req.params.id);
    if (existing.status === 'sales_closed') {
      throw new ApiError(
        409,
        'The draw inputs are already locked, so the draw can no longer be cancelled. Start the draw instead.'
      );
    }
    throw new ApiError(409, `A ${existing.status} campaign cannot be cancelled`);
  }
  // Simulated refunds for everyone who bought a ticket.
  await Ticket.updateMany({ campaign: campaign._id }, { $set: { paymentStatus: 'refunded' } });
  drawService.emitCampaignStatus(campaign, null);
  res.json({ campaign: adminCampaign(campaign) });
});
