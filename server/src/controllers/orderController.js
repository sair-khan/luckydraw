'use strict';

const crypto = require('crypto');
const mongoose = require('mongoose');
const Order = require('../models/Order');
const Campaign = require('../models/Campaign');
const Ticket = require('../models/Ticket');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { newOrderId } = require('../utils/format');
const { publicTicket } = require('../utils/serializers');
const { getSettings } = require('../services/settingsService');
const { findActive } = require('../services/paymentMethodService');
const PaymentRecord = require('../models/PaymentRecord');
const testGateway = require('../services/testGateway');
const { approveAndIssue } = require('../services/ticketIssueService');
const { sendPaymentApproved, sendPaymentReceived, sendNewPaymentAlert } = require('../services/notificationService');
const { normalizeNumber, sendForOrder } = require('../services/whatsappService');

const OPEN = ['pending', 'submitted'];
const MAX_OPEN_ORDERS_PER_USER = 5;

const str = (v, max = 200) => String(v == null ? '' : v).trim().slice(0, max);
const round2 = (n) => Math.round(n * 100) / 100;
const newTxnId = () =>
  `TXN-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function paging(req, defaultLimit = 20) {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

const campaignRef = (c) =>
  c && c.title ? { id: String(c._id), title: c.title, status: c.status } : { id: c ? String(c) : null };

/** Same shape for buyers and admins; the admin list adds `buyer`. */
function orderView(o, extra = {}) {
  return {
    id: String(o._id),
    orderId: o.orderId,
    status: o.status === 'processing' ? 'submitted' : o.status,
    contact:
      o.contact && o.contact.name
        ? { name: o.contact.name, accountNumber: o.contact.accountNumber, phone: o.contact.phone, whatsapp: o.contact.whatsapp }
        : null,
    quantity: o.quantity,
    unitPrice: o.unitPrice,
    baseAmount: o.baseAmount,
    baseCurrency: o.baseCurrency,
    currency: { code: o.currency.code, rate: o.currency.rate, amount: o.currency.amount },
    method: o.method
      ? {
          type: o.method.type,
          label: o.method.label,
          accountTitle: o.method.accountTitle,
          accountNumber: o.method.accountNumber,
          bankName: o.method.bankName,
          iban: o.method.iban,
          branch: o.method.branch,
          instructions: o.method.instructions,
        }
      : null,
    proof: o.proof && o.proof.txnId
      ? {
          txnId: o.proof.txnId,
          senderBank: o.proof.senderBank,
          senderName: o.proof.senderName,
          senderAccount: o.proof.senderAccount,
          note: o.proof.note,
          submittedAt: o.proof.submittedAt,
        }
      : null,
    rejectionReason: o.status === 'rejected' && o.review ? o.review.reason : undefined,
    receiptNo: o.receiptNo,
    successTxnId: o.successTxnId,
    isTest: Boolean(o.isTest),
    ticketRange: o.firstNumber ? { first: o.firstNumber, last: o.lastNumber } : null,
    approvedAt: o.approvedAt,
    createdAt: o.createdAt,
    campaign: campaignRef(o.campaign),
    ...extra,
  };
}

/** Result of the automatic WhatsApp message (admin lists only). */
const noticeView = (o) =>
  o.whatsappNotice && o.whatsappNotice.status
    ? { status: o.whatsappNotice.status, at: o.whatsappNotice.at, error: o.whatsappNotice.error }
    : null;

/** Copy of the receiving account, saved on the order. */
const methodSnapshot = (m) => ({
  type: m.type,
  label: m.title,
  accountTitle: m.accountTitle,
  accountNumber: m.accountNumber,
  bankName: m.bankName,
  iban: m.iban,
  branch: m.branch,
  instructions: m.instructions,
});

/* ====================================================================== buyer */

/** POST /api/orders  { campaignId, quantity, method, currency } */
exports.create = asyncHandler(async (req, res) => {
  // Admins run the draw, so they may not buy tickets (keeps the draw fair).
  if (req.user.role === 'admin') throw new ApiError(403, "Admin can't buy a ticket.");

  const { campaignId } = req.body;
  const quantity = Number(req.body.quantity);

  if (!mongoose.isValidObjectId(campaignId)) throw new ApiError(404, 'Campaign not found');
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000) {
    throw new ApiError(400, 'Quantity must be a whole number between 1 and 1000');
  }

  const contactName = str(req.body.name, 100);
  const contactAccount = str(req.body.accountNumber, 40);
  if (contactName.length < 2) throw new ApiError(400, 'Please enter your full name');
  // Wallet numbers, bank account numbers and IBANs: 7-34 letters/digits, spaces and dashes allowed.
  const compactAccount = contactAccount.replace(/[\s-]/g, '');
  if (!/^[a-z0-9]{7,34}$/i.test(compactAccount) || !/\d/.test(compactAccount)) {
    throw new ApiError(400, 'Please enter a valid account number');
  }

  // WhatsApp is optional: confirmations always go to the buyer's email. If a number is given it must be valid.
  const whatsappRaw = str(req.body.whatsapp, 30);
  const whatsapp = whatsappRaw ? normalizeNumber(whatsappRaw) : null;
  if (whatsappRaw && !whatsapp) {
    throw new ApiError(400, 'Please enter a valid WhatsApp number with the country code, for example +923001234567');
  }

  const settings = await getSettings();
  if (settings.payments.demoMode) {
    throw new ApiError(409, 'Manual payments are switched off (demo checkout is active). Use the instant checkout.');
  }

  const method = await findActive(str(req.body.methodId, 40), str(req.body.method, 20));
  if (!method) throw new ApiError(400, 'Please choose one of the available payment methods');

  const enabledCurrencies = settings.currency.options.filter((c) => c.enabled);
  const base = settings.currency.base;
  const wanted = str(req.body.currency, 3).toUpperCase();
  const cur = enabledCurrencies.find((c) => c.code === wanted) || enabledCurrencies.find((c) => c.code === base);
  if (!cur) throw new ApiError(500, 'No currency is configured. Please contact support.');
  const rate = cur.code === base ? 1 : cur.rate;

  const campaign = await Campaign.findById(campaignId);
  if (!campaign || campaign.status === 'draft') throw new ApiError(404, 'Campaign not found');
  if (campaign.status !== 'active' || campaign.endsAt <= new Date()) {
    throw new ApiError(409, 'Ticket sales for this draw are closed');
  }

  const openOrders = await Order.find({ user: req.user._id, status: { $in: [...OPEN, 'processing'] } }).select(
    'quantity campaign'
  );
  if (openOrders.length >= MAX_OPEN_ORDERS_PER_USER) {
    throw new ApiError(
      429,
      `You already have ${openOrders.length} unpaid orders. Complete or cancel one before placing another.`
    );
  }
  const openQty = openOrders
    .filter((o) => String(o.campaign) === String(campaign._id))
    .reduce((sum, o) => sum + o.quantity, 0);
  const owned = await Ticket.countDocuments({ campaign: campaign._id, user: req.user._id });
  if (owned + openQty + quantity > campaign.maxTicketsPerUser) {
    throw new ApiError(
      400,
      `Limit is ${campaign.maxTicketsPerUser} tickets per person (you hold ${owned} and have ${openQty} awaiting approval)`
    );
  }
  if (quantity > campaign.maxTickets - campaign.ticketsSold) {
    throw new ApiError(409, 'Not enough tickets left for that quantity');
  }

  const baseAmount = round2(quantity * campaign.ticketPrice);
  const order = await Order.create({
    method: methodSnapshot(method),
    orderId: newOrderId(crypto),
    successTxnId: newTxnId(),
    user: req.user._id,
    campaign: campaign._id,
    contact: { name: contactName, accountNumber: contactAccount, ...(whatsapp ? { whatsapp } : {}) },
    quantity,
    unitPrice: campaign.ticketPrice,
    baseAmount,
    baseCurrency: base,
    currency: { code: cur.code, rate, amount: round2(baseAmount * rate) },
    status: 'pending',
  });

  // Remember the number so the buy form is pre-filled next time (never replaces a number already on the account).
  if (whatsapp) await User.updateOne(
    { _id: req.user._id, $or: [{ whatsapp: { $exists: false } }, { whatsapp: '' }, { whatsapp: null }] },
    { $set: { whatsapp } }
  );

  res.status(201).json({ order: orderView(order, { campaign: { id: String(campaign._id), title: campaign.title } }) });
});

async function findOwnedOrder(req) {
  const order = await Order.findOne({ orderId: req.params.orderId, user: req.user._id });
  if (!order) throw new ApiError(404, 'Order not found');
  return order;
}

/** POST /api/orders/:orderId/method  { methodId }  - switch the receiving account before submitting proof */
exports.changeMethod = asyncHandler(async (req, res) => {
  const method = await findActive(str(req.body.methodId, 40));
  if (!method) throw new ApiError(400, 'Please choose one of the available payment methods');

  const order = await Order.findOneAndUpdate(
    { orderId: req.params.orderId, user: req.user._id, status: 'pending' },
    { $set: { method: methodSnapshot(method) } },
    { new: true }
  );
  if (!order) throw new ApiError(409, 'The payment account can no longer be changed for this order');
  res.json({ order: orderView(order) });
});

/** POST /api/orders/:orderId/proof  { txnId, senderName, senderAccount?, note? } */
exports.submitProof = asyncHandler(async (req, res) => {
  const order = await findOwnedOrder(req);
  if (!OPEN.includes(order.status)) throw new ApiError(409, `This order is already ${order.status}`);

  const txnId = str(req.body.txnId, 60).replace(/\s+/g, '').toUpperCase();
  const senderName = str(req.body.senderName, 100);
  const senderBank = str(req.body.senderBank, 80);
  if (senderBank.length < 2) throw new ApiError(400, 'Please select your bank or wallet');
  if (txnId.length < 4) throw new ApiError(400, 'Please enter the transaction ID from your payment receipt');
  if (senderName.length < 2) throw new ApiError(400, 'Please enter the name on the account you paid from');

  const duplicate = await Order.findOne({
    'proof.txnId': txnId,
    status: { $in: ['submitted', 'processing', 'approved'] },
    _id: { $ne: order._id },
  });
  if (duplicate) throw new ApiError(409, 'This transaction ID has already been used for another order');

  order.proof = {
    txnId,
    senderBank,
    senderName,
    senderAccount: str(req.body.senderAccount, 60),
    note: str(req.body.note, 300),
    submittedAt: new Date(),
  };
  order.status = 'submitted';
  if (!order.successTxnId) order.successTxnId = newTxnId(); // orders placed before IDs were added
  await order.save();

  // Emails: one to the buyer (we got your details) and one to the admin (a payment needs checking).
  // Awaited because a Vercel function stops as soon as it replies. Neither can fail the request.
  await sendPaymentReceived(order, req.user);
  await sendNewPaymentAlert(order);

  res.json({ order: orderView(order) });
});

/** POST /api/orders/:orderId/cancel */
exports.cancel = asyncHandler(async (req, res) => {
  const order = await Order.findOneAndUpdate(
    { orderId: req.params.orderId, user: req.user._id, status: { $in: OPEN } },
    { $set: { status: 'cancelled' } },
    { new: true }
  );
  if (!order) throw new ApiError(409, 'This order can no longer be cancelled');
  res.json({ order: orderView(order) });
});

/** GET /api/orders/mine */
exports.mine = asyncHandler(async (req, res) => {
  const orders = await Order.find({ user: req.user._id })
    .sort({ createdAt: -1 })
    .limit(100)
    .populate('campaign', 'title status');
  res.json({ orders: orders.map((o) => orderView(o)) });
});

/** GET /api/orders/:orderId  (buyer or admin). Includes issued tickets once approved. */
exports.getOne = asyncHandler(async (req, res) => {
  const order = await Order.findOne({ orderId: req.params.orderId })
    .populate('campaign', 'title status')
    .populate('user', 'name email');
  if (!order) throw new ApiError(404, 'Order not found');

  const isOwner = order.user && String(order.user._id) === String(req.user._id);
  if (!isOwner && req.user.role !== 'admin') throw new ApiError(404, 'Order not found');

  const tickets = order.status === 'approved' ? await Ticket.find({ orderId: order.orderId }).sort({ number: 1 }) : [];

  res.json({
    order: orderView(order, {
      buyer: order.user ? { name: order.user.name, email: order.user.email } : null,
    }),
    tickets: tickets.map(publicTicket),
    testGateway: isOwner && testGateway.isEnabled(),
  });
});

/**
 * POST /api/orders/:orderId/test-pay  { result: 'success' | 'failed' }
 * TEST ONLY: imitates a payment gateway. No real money is moved.
 */
exports.testPay = asyncHandler(async (req, res) => {
  if (!testGateway.isEnabled()) throw new ApiError(404, 'The test gateway is switched off');
  const { result } = req.body;
  if (!['success', 'failed'].includes(result)) throw new ApiError(400, 'Result must be success or failed');

  const order = await findOwnedOrder(req);
  if (order.status !== 'pending') throw new ApiError(409, `This order is already ${order.status}`);

  // A real gateway would send this to a callback address. It is checked the same way here.
  const { payload, signature } = testGateway.createConfirmation(order, result);
  if (!testGateway.verify(payload, signature) || payload.amount !== order.currency.amount) {
    throw new ApiError(400, 'The payment confirmation could not be verified');
  }

  const record = await PaymentRecord.create({
    gatewayRef: payload.gatewayRef,
    orderId: order.orderId,
    user: order.user,
    campaign: order.campaign,
    methodLabel: order.method.label,
    amount: payload.amount,
    currency: payload.currency,
    result,
    note: result === 'failed' ? 'Simulated payment failure' : undefined,
  });

  if (result === 'failed') return res.json({ result, gatewayRef: payload.gatewayRef });

  try {
    const { order: issued, tickets } = await approveAndIssue({
      filter: { _id: order._id },
      fromStatuses: ['pending'],
      paymentStatus: 'simulated',
      receiptPrefix: 'TEST',
      successTxnId: newTxnId(),
      extra: { isTest: true },
    });
    record.ticketsIssued = tickets.length;
    await record.save();

    // WhatsApp confirmation with the ticket numbers (background; never blocks or undoes the payment).
    sendForOrder(issued, tickets).catch(() => {});
  } catch (err) {
    record.note = `Tickets not issued: ${err.message}`;
    await record.save();
    throw err;
  }

  return res.json({ result, gatewayRef: payload.gatewayRef });
});

/* ====================================================================== admin */

/** GET /api/admin/payment-records  (latest 200 test gateway attempts) */
exports.adminPaymentRecords = asyncHandler(async (_req, res) => {
  const records = await PaymentRecord.find()
    .sort({ createdAt: -1 })
    .limit(200)
    .populate('user', 'name email')
    .populate('campaign', 'title');
  res.json({
    enabled: testGateway.isEnabled(),
    records: records.map((r) => ({
      id: String(r._id),
      gatewayRef: r.gatewayRef,
      orderId: r.orderId,
      buyer: r.user ? { name: r.user.name, email: r.user.email } : null,
      draw: r.campaign ? r.campaign.title : null,
      methodLabel: r.methodLabel,
      amount: r.amount,
      currency: r.currency,
      result: r.result,
      ticketsIssued: r.ticketsIssued,
      note: r.note,
      createdAt: r.createdAt,
    })),
  });
});

/** GET /api/admin/orders?status=&q=&page= */
exports.adminList = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paging(req);
  const filter = {};
  if (['pending', 'submitted', 'approved', 'rejected', 'cancelled'].includes(req.query.status)) {
    filter.status = req.query.status;
  }
  if (req.query.q && String(req.query.q).trim()) {
    const rx = new RegExp(escapeRegex(String(req.query.q).trim()), 'i');
    const users = await User.find({ $or: [{ name: rx }, { email: rx }] }).select('_id').limit(100).lean();
    filter.$or = [
      { orderId: rx },
      { 'proof.txnId': rx },
      { 'proof.senderName': rx },
      { user: { $in: users.map((u) => u._id) } },
    ];
  }

  const [orders, total, counts] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('user', 'name email')
      .populate('campaign', 'title status'),
    Order.countDocuments(filter),
    Order.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);

  const c = Object.fromEntries(counts.map((r) => [r._id, r.n]));
  const all = Object.values(c).reduce((a, b) => a + b, 0);

  res.json({
    orders: orders.map((o) =>
      orderView(o, {
        buyer: o.user ? { id: String(o.user._id), name: o.user.name, email: o.user.email } : null,
        whatsappNotice: noticeView(o),
      })
    ),
    counts: {
      pending: c.pending || 0,
      submitted: (c.submitted || 0) + (c.processing || 0),
      approved: c.approved || 0,
      rejected: c.rejected || 0,
      cancelled: c.cancelled || 0,
      all,
    },
    page,
    limit,
    total,
    pages: Math.max(1, Math.ceil(total / limit)),
  });
});

/**
 * POST /api/admin/orders/:orderId/approve
 * Verifies the payment: atomically reserves ticket numbers and issues the tickets.
 */
exports.adminApprove = asyncHandler(async (req, res) => {
  // Safety check against mistakes: the admin must type the exact amount that reached the account.
  const target = await Order.findOne({ orderId: req.params.orderId }).select('currency');
  if (!target) throw new ApiError(404, 'Order not found');
  const expected = round2(target.currency.amount);
  const received = round2(Number(String(req.body.receivedAmount == null ? '' : req.body.receivedAmount).replace(/,/g, '')));
  if (!Number.isFinite(received) || received !== expected) {
    throw new ApiError(
      400,
      `The amount you entered does not match this order (${target.currency.code} ${expected}). Check your account again before approving.`
    );
  }

  const { order, tickets } = await approveAndIssue({
    filter: { orderId: req.params.orderId },
    fromStatuses: OPEN,
    paymentStatus: 'paid',
    receiptPrefix: 'RCPT',
    successTxnId: newTxnId(),
    extra: { 'review.by': req.user._id, 'review.at': new Date() },
  });

  // Tell the buyer by email. On Vercel a function stops as soon as it replies, so we wait for the email.
  // sendPaymentApproved never throws, so a mail problem cannot undo the approval.
  await sendPaymentApproved(order);
  // WhatsApp confirmation with transaction ID and ticket numbers (awaited for the same reason).
  await Promise.race([
    sendForOrder(order, tickets).catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, 8000)),
  ]);

  res.json({
    order: orderView(order, { buyer: order.user ? { name: order.user.name, email: order.user.email } : null }),
    tickets: tickets.map(publicTicket),
  });
});

/** POST /api/admin/orders/:orderId/resend-whatsapp  (approved orders only) */
exports.adminResendWhatsapp = asyncHandler(async (req, res) => {
  const order = await Order.findOne({ orderId: req.params.orderId })
    .populate('user', 'name email')
    .populate('campaign', 'title status endsAt');
  if (!order) throw new ApiError(404, 'Order not found');
  if (order.status !== 'approved') throw new ApiError(409, 'Only approved orders have tickets to send');
  if (!order.contact || !order.contact.whatsapp) throw new ApiError(400, 'This order has no WhatsApp number');

  const tickets = await Ticket.find({ orderId: order.orderId }).sort({ number: 1 });
  const result = await sendForOrder(order, tickets);
  res.json({ result: { status: result.status, error: result.error } });
});

/** POST /api/admin/orders/:orderId/reject  { reason } */
exports.adminReject = asyncHandler(async (req, res) => {
  const reason = str(req.body.reason, 300);
  if (reason.length < 3) throw new ApiError(400, 'Please give the buyer a short reason for the rejection');

  const order = await Order.findOneAndUpdate(
    { orderId: req.params.orderId, status: { $in: OPEN } },
    { $set: { status: 'rejected', 'review.reason': reason, 'review.at': new Date(), 'review.by': req.user._id } },
    { new: true }
  )
    .populate('user', 'name email')
    .populate('campaign', 'title status');

  if (!order) {
    const existing = await Order.findOne({ orderId: req.params.orderId }).select('status');
    if (!existing) throw new ApiError(404, 'Order not found');
    throw new ApiError(409, `This order is already ${existing.status}`);
  }

  res.json({ order: orderView(order, { buyer: order.user ? { name: order.user.name, email: order.user.email } : null }) });
});
