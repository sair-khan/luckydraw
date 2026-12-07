'use strict';

const mongoose = require('mongoose');
const { createCommitment } = require('../utils/provablyFair');

const { Schema } = mongoose;

const CAMPAIGN_STATUS = ['draft', 'active', 'sales_closed', 'live', 'completed', 'cancelled'];

// ---------------------------------------------------------------------------
// Prize tier (embedded)
// ---------------------------------------------------------------------------
const prizeSchema = new Schema(
  {
    tier: { type: Number, required: true, min: 1 }, // 1 = Grand Prize
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 500 },
    quantity: { type: Number, required: true, min: 1, default: 1 }, // e.g. 10 smartphones
    costPerUnit: { type: Number, required: true, min: 0 }, // admin's investment per item
    imageUrl: { type: String, trim: true },
  },
  { _id: true }
);

prizeSchema.virtual('totalCost').get(function totalCost() {
  return this.quantity * this.costPerUnit;
});

// ---------------------------------------------------------------------------
// Provably fair state (embedded)
// ---------------------------------------------------------------------------
const fairnessSchema = new Schema(
  {
    // Published immediately: SHA256(serverSeed)
    serverHash: { type: String, required: true, index: true },
    // Secret until the draw finishes. Never selected by default.
    serverSeed: { type: String, select: false },
    seedRevealed: { type: Boolean, default: false },
    revealedAt: Date,

    // Frozen when sales close (inputs the admin could not predict at commit time)
    ticketsAtClose: { type: Number, min: 0 },
    publicEntropy: {
      source: { type: String, trim: true }, // e.g. "drand:quicknet", "btc-block"
      reference: { type: String, trim: true }, // e.g. round number / block height
      value: { type: String, trim: true }, // the entropy itself
      fetchedAt: Date,
    },
    algorithmVersion: { type: String },

    // How many times sales were reopened after the inputs had been locked (shown publicly)
    reopenCount: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

// ---------------------------------------------------------------------------
// Campaign
// ---------------------------------------------------------------------------
const campaignSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 140 },
    description: { type: String, trim: true, maxlength: 2000 },
    bannerUrl: { type: String, trim: true },

    ticketPrice: { type: Number, required: true, min: 0 },
    maxTickets: { type: Number, required: true, min: 1 },
    maxTicketsPerUser: { type: Number, min: 1, default: 50 },
    ticketsSold: { type: Number, default: 0, min: 0 },

    // When ticket sales end and the draw takes place
    endsAt: { type: Date, required: true, index: true },

    status: { type: String, enum: CAMPAIGN_STATUS, default: 'draft', index: true },

    prizes: {
      type: [prizeSchema],
      validate: [(v) => Array.isArray(v) && v.length > 0, 'At least one prize tier is required'],
    },

    fairness: { type: fairnessSchema },

    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

// ---------------------------------------------------------------------------
// Virtuals
// ---------------------------------------------------------------------------
campaignSchema.virtual('totalInvestment').get(function totalInvestment() {
  return (this.prizes || []).reduce((sum, p) => sum + p.quantity * p.costPerUnit, 0);
});

campaignSchema.virtual('totalWinners').get(function totalWinners() {
  return (this.prizes || []).reduce((sum, p) => sum + p.quantity, 0);
});

campaignSchema.virtual('totalRevenue').get(function totalRevenue() {
  return this.ticketsSold * this.ticketPrice;
});

campaignSchema.virtual('netProfit').get(function netProfit() {
  return this.totalRevenue - this.totalInvestment;
});

// ---------------------------------------------------------------------------
// Validation rules
// ---------------------------------------------------------------------------
campaignSchema.pre('validate', function validateCampaign(next) {
  // Unique tiers
  const tiers = this.prizes.map((p) => p.tier);
  if (new Set(tiers).size !== tiers.length) {
    return next(new Error('Prize tiers must be unique'));
  }

  // Must be possible to award every prize
  if (this.totalWinners > this.maxTickets) {
    return next(
      new Error(`Total prize count (${this.totalWinners}) cannot exceed maxTickets (${this.maxTickets})`)
    );
  }

  // Sales can never exceed capacity
  if (this.ticketsSold > this.maxTickets) {
    return next(new Error('ticketsSold cannot exceed maxTickets'));
  }

  // End date must be in the future when the campaign is created
  if (this.isNew && this.endsAt <= new Date()) {
    return next(new Error('endsAt must be in the future'));
  }

  return next();
});

// PRE-COMMITMENT: generate the seed + public hash as soon as the campaign exists,
// i.e. before a single ticket is sold.
campaignSchema.pre('validate', function commitSeed(next) {
  if (this.isNew && !this.fairness?.serverHash) {
    const { serverSeed, serverHash } = createCommitment();
    this.fairness = { serverSeed, serverHash };
  }
  next();
});

// ---------------------------------------------------------------------------
// Atomic ticket reservation (prevents overselling under concurrency)
// ---------------------------------------------------------------------------
/**
 * Atomically reserve `quantity` tickets. Returns the updated campaign and the
 * first/last ticket numbers reserved, or null if sold out / closed.
 * Ticket numbers are sequential per campaign: 1..maxTickets.
 */
campaignSchema.statics.reserveTickets = async function reserveTickets(campaignId, quantity) {
  const updated = await this.findOneAndUpdate(
    {
      _id: campaignId,
      status: 'active',
      endsAt: { $gt: new Date() },
      $expr: { $lte: [{ $add: ['$ticketsSold', quantity] }, '$maxTickets'] },
    },
    { $inc: { ticketsSold: quantity } },
    { new: true }
  );
  if (!updated) return null;

  const lastNumber = updated.ticketsSold;
  const firstNumber = lastNumber - quantity + 1;
  return { campaign: updated, firstNumber, lastNumber };
};

// ---------------------------------------------------------------------------
// Never leak the secret seed before it is revealed
// ---------------------------------------------------------------------------
const hideSecretSeed = (_doc, ret) => {
  if (ret.fairness && !ret.fairness.seedRevealed) {
    delete ret.fairness.serverSeed;
  }
  delete ret.__v;
  delete ret.id;
  return ret;
};
campaignSchema.set('toJSON', { virtuals: true, transform: hideSecretSeed });
campaignSchema.set('toObject', { virtuals: true, transform: hideSecretSeed });

campaignSchema.index({ status: 1, endsAt: 1 });

module.exports = mongoose.model('Campaign', campaignSchema);
module.exports.CAMPAIGN_STATUS = CAMPAIGN_STATUS;
