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

module.exports = { getOverview, getCampaignFinancials };
