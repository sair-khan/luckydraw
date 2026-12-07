'use strict';

const crypto = require('crypto');
const Order = require('../models/Order');
const Campaign = require('../models/Campaign');
const Ticket = require('../models/Ticket');
const ApiError = require('../utils/ApiError');
const drawService = require('./drawService');

const newReceiptNo = (prefix) =>
  `${prefix}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

/**
 * Approves one order and issues its tickets. Used by admin approval and by the test gateway.
 * The order is claimed first, so it can never be approved twice.
 */
async function approveAndIssue({ filter, fromStatuses, paymentStatus, receiptPrefix, successTxnId, extra = {} }) {
  const claimed = await Order.findOneAndUpdate(
    { ...filter, status: { $in: fromStatuses } },
    { $set: { status: 'processing' } },
    { new: false }
  );
  if (!claimed) {
    const existing = await Order.findOne(filter).select('status');
    if (!existing) throw new ApiError(404, 'Order not found');
    throw new ApiError(409, `This order is already ${existing.status}`);
  }
  const revert = () => Order.updateOne({ _id: claimed._id }, { $set: { status: claimed.status } });

  let reservation;
  try {
    const campaign = await Campaign.findById(claimed.campaign);
    if (!campaign || campaign.status !== 'active' || campaign.endsAt <= new Date()) {
      throw new ApiError(
        409,
        'Ticket sales for this draw are closed, so tickets can no longer be issued. Reject this order and refund the buyer.'
      );
    }
    reservation = await Campaign.reserveTickets(claimed.campaign, claimed.quantity);
    if (!reservation) {
      throw new ApiError(409, 'Not enough tickets are left. Reject this order and refund the buyer.');
    }
  } catch (err) {
    await revert();
    throw err;
  }

  const { firstNumber, lastNumber } = reservation;
  const docs = [];
  for (let n = firstNumber; n <= lastNumber; n += 1) {
    docs.push({
      campaign: claimed.campaign,
      user: claimed.user,
      number: n,
      code: Ticket.formatCode(n),
      orderId: claimed.orderId,
      pricePaid: claimed.unitPrice,
      paymentStatus,
    });
  }

  let tickets = null;
  for (let attempt = 0; attempt < 2 && !tickets; attempt += 1) {
    try {
      tickets = await Ticket.insertMany(docs);
    } catch (err) {
      console.error(`[orders] ticket insert attempt ${attempt + 1} failed:`, err.message);
    }
  }

  if (!tickets) {
    const released = await Campaign.findOneAndUpdate(
      { _id: claimed.campaign, ticketsSold: lastNumber },
      { $inc: { ticketsSold: -claimed.quantity } }
    );
    if (!released) {
      console.error(`[orders] CRITICAL: numbers ${firstNumber}-${lastNumber} reserved but not stored (${claimed.orderId})`);
    }
    await revert();
    throw new ApiError(500, 'Could not issue the tickets, please try again');
  }

  const order = await Order.findByIdAndUpdate(
    claimed._id,
    {
      $set: {
        status: 'approved',
        receiptNo: newReceiptNo(receiptPrefix),
        successTxnId: claimed.successTxnId || successTxnId,
        firstNumber,
        lastNumber,
        approvedAt: new Date(),
        ...extra,
      },
    },
    { new: true }
  )
    .populate('user', 'name email')
    .populate('campaign', 'title status endsAt');

  drawService.emitTicketsUpdate(reservation.campaign);

  return { order, tickets };
}

module.exports = { approveAndIssue };
