'use strict';

/**
 * Financial Analytics Engine (MongoDB aggregation pipelines).
 *
 *   Total Tickets Sold = count of non-refunded tickets
 *   Total Revenue      = sum of pricePaid  (== ticketsSold * ticketPrice)
 *   Total Investment   = sum over prizes of (quantity * costPerUnit)
 *   Net Profit         = Revenue - Investment
 *
 * Everything is computed inside MongoDB so the numbers are always live and consistent.
 */

const mongoose = require('mongoose');
const Campaign = require('../models/Campaign');
const Ticket = require('../models/Ticket');

const REPORTABLE_STATUSES = ['active', 'sales_closed', 'live', 'completed'];

/** Pipeline stages that attach live sales + investment + profit to each campaign. */
const financialStages = [
  {
    $lookup: {
      from: 'tickets',
      let: { cid: '$_id' },
      pipeline: [
        { $match: { $expr: { $eq: ['$campaign', '$$cid'] }, paymentStatus: { $ne: 'refunded' } } },
        { $group: { _id: null, count: { $sum: 1 }, revenue: { $sum: '$pricePaid' } } },
      ],
      as: 'sales',
    },
  },
  {
    $addFields: {
      liveTicketsSold: { $ifNull: [{ $arrayElemAt: ['$sales.count', 0] }, 0] },
      revenue: { $ifNull: [{ $arrayElemAt: ['$sales.revenue', 0] }, 0] },
      investment: {
        $reduce: {
          input: '$prizes',
          initialValue: 0,
          in: { $add: ['$$value', { $multiply: ['$$this.quantity', '$$this.costPerUnit'] }] },
        },
      },
    },
  },
  { $addFields: { netProfit: { $subtract: ['$revenue', '$investment'] } } },
];

/** Dashboard overview across all reportable campaigns. */
async function getOverview() {
  const [result] = await Campaign.aggregate([
    { $match: { status: { $in: REPORTABLE_STATUSES } } },
    ...financialStages,
    {
      $facet: {
        totals: [
          {
            $group: {
              _id: null,
              campaigns: { $sum: 1 },
              ticketsSold: { $sum: '$liveTicketsSold' },
              revenue: { $sum: '$revenue' },
              investment: { $sum: '$investment' },
              netProfit: { $sum: '$netProfit' },
            },
          },
        ],
        campaigns: [
          { $sort: { createdAt: -1 } },
          {
            $project: {
              _id: 0,
              id: '$_id',
              title: 1,
              status: 1,
              ticketPrice: 1,
              maxTickets: 1,
              endsAt: 1,
              ticketsSold: '$liveTicketsSold',
              revenue: 1,
              investment: 1,
              netProfit: 1,
            },
          },
        ],
      },
    },
  ]);

  const totals = (result.totals && result.totals[0]) || {
    campaigns: 0,
    ticketsSold: 0,
    revenue: 0,
    investment: 0,
    netProfit: 0,
  };
  delete totals._id;

  const statusCounts = await Campaign.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]);
  const byStatus = Object.fromEntries(statusCounts.map((s) => [s._id, s.count]));

  return {
    totals: {
      ...totals,
      profitMargin: totals.revenue > 0 ? totals.netProfit / totals.revenue : 0,
    },
    byStatus,
    campaigns: (result.campaigns || []).map((c) => ({ ...c, id: String(c.id) })),
  };
}

/** Full financial picture of a single campaign (includes day-by-day sales and top buyers). */
async function getCampaignFinancials(campaignId) {
  const _id = new mongoose.Types.ObjectId(String(campaignId));

  const [summary] = await Campaign.aggregate([
    { $match: { _id } },
    ...financialStages,
    {
      $project: {
        _id: 0,
        ticketPrice: 1,
        maxTickets: 1,
        ticketsSold: '$liveTicketsSold',
        revenue: 1,
        investment: 1,
        netProfit: 1,
      },
    },
  ]);

  if (!summary) return null;

  const salesByDay = await Ticket.aggregate([
    { $match: { campaign: _id, paymentStatus: { $ne: 'refunded' } } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
        tickets: { $sum: 1 },
        revenue: { $sum: '$pricePaid' },
      },
    },
    { $sort: { _id: 1 } },
    { $project: { _id: 0, date: '$_id', tickets: 1, revenue: 1 } },
  ]);

  const topBuyers = await Ticket.aggregate([
    { $match: { campaign: _id, paymentStatus: { $ne: 'refunded' } } },
    { $group: { _id: '$user', tickets: { $sum: 1 }, spent: { $sum: '$pricePaid' } } },
    { $sort: { tickets: -1 } },
    { $limit: 5 },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
    { $unwind: '$user' },
    { $project: { _id: 0, name: '$user.name', email: '$user.email', tickets: 1, spent: 1 } },
  ]);

  const uniqueBuyers = await Ticket.distinct('user', { campaign: _id, paymentStatus: { $ne: 'refunded' } });

  const breakEvenTickets =
    summary.ticketPrice > 0 ? Math.ceil(summary.investment / summary.ticketPrice) : null;

  return {
    ...summary,
    profitMargin: summary.revenue > 0 ? summary.netProfit / summary.revenue : 0,
    sellThrough: summary.maxTickets > 0 ? summary.ticketsSold / summary.maxTickets : 0,
    maxPotentialRevenue: summary.maxTickets * summary.ticketPrice,
    maxPotentialProfit: summary.maxTickets * summary.ticketPrice - summary.investment,
    breakEvenTickets,
    uniqueBuyers: uniqueBuyers.length,
    salesByDay,
    topBuyers,
  };
}

/* ------------------------------------------------------------------ trends (up / down) */

const DAY_MS = 24 * 60 * 60 * 1000;

function safeZone(tz) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return 'UTC';
  }
}

const dayKey = (date, tz) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);

/** Percent change from `previous` to `current`; null when there is nothing to compare against. */
const pctChange = (current, previous) => (previous > 0 ? (current - previous) / previous : null);

const sum = (rows, key) => rows.reduce((s, r) => s + r[key], 0);

/**
 * Sales trend for the dashboard graph.
 *  - `series`: one point per day (zero-filled) for the last `days` days
 *  - `current` vs `previous`: totals for this period and the equal period before it
 *  - `campaigns`: tickets sold in the last 7 days vs the 7 days before, per draw
 */
async function getTrends({ days = 30, tz = 'UTC' } = {}) {
  const span = [7, 30, 90].includes(days) ? days : 30;
  const zone = safeZone(tz);
  const now = new Date();

  const since = new Date(now.getTime() - span * 2 * DAY_MS);
  const rows = await Ticket.aggregate([
    { $match: { paymentStatus: { $ne: 'refunded' }, createdAt: { $gte: since } } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: zone } },
        tickets: { $sum: 1 },
        revenue: { $sum: '$pricePaid' },
      },
    },
  ]);
  const byDay = new Map(rows.map((r) => [r._id, r]));

  const all = [];
  const seen = new Set();
  for (let i = span * 2 - 1; i >= 0; i -= 1) {
    const key = dayKey(new Date(now.getTime() - i * DAY_MS), zone);
    if (seen.has(key)) continue; // daylight-saving edge case
    seen.add(key);
    const r = byDay.get(key);
    all.push({ date: key, tickets: r ? r.tickets : 0, revenue: r ? r.revenue : 0 });
  }

  const series = all.slice(-span);
  const earlier = all.slice(0, Math.max(0, all.length - span));
  const current = { tickets: sum(series, 'tickets'), revenue: sum(series, 'revenue') };
  const previous = { tickets: sum(earlier, 'tickets'), revenue: sum(earlier, 'revenue') };

  // Per draw: last 7 days vs the 7 days before.
  const weekAgo = new Date(now.getTime() - 7 * DAY_MS);
  const twoWeeksAgo = new Date(now.getTime() - 14 * DAY_MS);
  const perCampaign = await Ticket.aggregate([
    { $match: { paymentStatus: { $ne: 'refunded' }, createdAt: { $gte: twoWeeksAgo } } },
    {
      $group: {
        _id: '$campaign',
        recent: { $sum: { $cond: [{ $gte: ['$createdAt', weekAgo] }, 1, 0] } },
        earlier: { $sum: { $cond: [{ $gte: ['$createdAt', weekAgo] }, 0, 1] } },
      },
    },
    { $sort: { recent: -1 } },
    { $limit: 8 },
  ]);
  const titles = await Campaign.find({ _id: { $in: perCampaign.map((c) => c._id) } }).select('title status');
  const titleById = new Map(titles.map((c) => [String(c._id), c]));

  return {
    days: span,
    timezone: zone,
    series,
    current,
    previous,
    change: {
      tickets: pctChange(current.tickets, previous.tickets),
      revenue: pctChange(current.revenue, previous.revenue),
    },
    campaigns: perCampaign
      .filter((c) => titleById.has(String(c._id)))
      .map((c) => ({
        id: String(c._id),
        title: titleById.get(String(c._id)).title,
        status: titleById.get(String(c._id)).status,
        recent: c.recent,
        earlier: c.earlier,
        change: pctChange(c.recent, c.earlier),
      })),
  };
}

module.exports = { getOverview, getCampaignFinancials, getTrends };
