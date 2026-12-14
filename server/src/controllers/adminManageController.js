'use strict';

const mongoose = require('mongoose');
const User = require('../models/User');
const Ticket = require('../models/Ticket');
const Draw = require('../models/Draw');
const Order = require('../models/Order');
const Campaign = require('../models/Campaign');
const ContactMessage = require('../models/ContactMessage');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendContactReply } = require('../services/notificationService');

/* ------------------------------------------------------------------ helpers */

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function paging(req, defaultLimit = 20) {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

function assertId(id, what = 'id') {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, `Invalid ${what}`);
}

const DB_STATES = ['disconnected', 'connected', 'connecting', 'disconnecting'];

const userRow = (u, stats) => ({
  id: String(u._id),
  name: u.name,
  email: u.email,
  role: u.role,
  isActive: u.isActive !== false,
  createdAt: u.createdAt,
  lastLoginAt: u.lastLoginAt || null,
  tickets: stats ? stats.tickets : 0,
  spent: stats ? stats.spent : 0,
});

/* ------------------------------------------------------------------- system */

/** GET /api/admin/system - counts for the dashboard + basic server health. */
exports.system = asyncHandler(async (_req, res) => {
  const [users, tickets, messages, draws, campaigns] = await Promise.all([
    User.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          admins: { $sum: { $cond: [{ $eq: ['$role', 'admin'] }, 1, 0] } },
          suspended: { $sum: { $cond: [{ $eq: ['$isActive', false] }, 1, 0] } },
        },
      },
    ]),
    Ticket.aggregate([
      { $match: { paymentStatus: { $ne: 'refunded' } } },
      { $group: { _id: null, total: { $sum: 1 }, revenue: { $sum: '$pricePaid' } } },
    ]),
    ContactMessage.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    Draw.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    Campaign.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);

  const toMap = (rows) => Object.fromEntries(rows.map((r) => [r._id, r.n]));
  const u = users[0] || { total: 0, admins: 0, suspended: 0 };
  const t = tickets[0] || { total: 0, revenue: 0 };
  const m = toMap(messages);
  const d = toMap(draws);
  const o = toMap(await Order.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]));

  res.json({
    users: { total: u.total, admins: u.admins, suspended: u.suspended, active: u.total - u.suspended },
    tickets: { total: t.total, revenue: t.revenue },
    messages: {
      new: m.new || 0,
      read: m.read || 0,
      resolved: m.resolved || 0,
      total: (m.new || 0) + (m.read || 0) + (m.resolved || 0),
    },
    draws: { byStatus: d, total: Object.values(d).reduce((a, b) => a + b, 0) },
    orders: {
      awaitingApproval: (o.submitted || 0) + (o.processing || 0),
      awaitingPayment: o.pending || 0,
      approved: o.approved || 0,
      rejected: o.rejected || 0,
    },
    campaigns: { byStatus: toMap(campaigns) },
    server: {
      nodeEnv: process.env.NODE_ENV || 'development',
      nodeVersion: process.version,
      uptimeSec: Math.round(process.uptime()),
      memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      database: DB_STATES[mongoose.connection.readyState] || 'unknown',
      time: new Date().toISOString(),
    },
  });
});

/* -------------------------------------------------------------------- users */

/** GET /api/admin/users?q=&role=&status=&page=&limit= */
exports.listUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paging(req);
  const filter = {};

  if (['user', 'admin'].includes(req.query.role)) filter.role = req.query.role;
  if (req.query.status === 'active') filter.isActive = { $ne: false };
  if (req.query.status === 'suspended') filter.isActive = false;
  if (req.query.q && String(req.query.q).trim()) {
    const rx = new RegExp(escapeRegex(String(req.query.q).trim()), 'i');
    filter.$or = [{ name: rx }, { email: rx }];
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  const stats = await Ticket.aggregate([
    { $match: { user: { $in: users.map((u) => u._id) }, paymentStatus: { $ne: 'refunded' } } },
    { $group: { _id: '$user', tickets: { $sum: 1 }, spent: { $sum: '$pricePaid' } } },
  ]);
  const byUser = new Map(stats.map((s) => [String(s._id), s]));

  res.json({
    users: users.map((u) => userRow(u, byUser.get(String(u._id)))),
    page,
    limit,
    total,
    pages: Math.max(1, Math.ceil(total / limit)),
  });
});

/** PATCH /api/admin/users/:id  body: { role?, isActive? } */
exports.updateUser = asyncHandler(async (req, res) => {
  assertId(req.params.id, 'user id');
  const { role, isActive } = req.body;
  const isSelf = String(req.user._id) === String(req.params.id);
  const update = {};

  if (role !== undefined) {
    if (!['user', 'admin'].includes(role)) throw new ApiError(400, 'Role must be "user" or "admin"');
    if (isSelf) throw new ApiError(400, 'You cannot change your own role');
    update.role = role;
  }
  if (isActive !== undefined) {
    if (typeof isActive !== 'boolean') throw new ApiError(400, 'isActive must be true or false');
    if (isSelf && !isActive) throw new ApiError(400, 'You cannot suspend your own account');
    update.isActive = isActive;
  }
  if (Object.keys(update).length === 0) throw new ApiError(400, 'Nothing to update');

  const user = await User.findByIdAndUpdate(req.params.id, { $set: update }, { new: true, runValidators: true });
  if (!user) throw new ApiError(404, 'User not found');
  res.json({ user: userRow(user) });
});

/** POST /api/admin/users/:id/reset-password  body: { password } */
exports.resetPassword = asyncHandler(async (req, res) => {
  assertId(req.params.id, 'user id');
  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'User not found');
  user.password = req.body.password; // hashed by the model's pre-save hook
  await user.save();
  res.json({ ok: true, message: `Password updated for ${user.email}` });
});

/* ------------------------------------------------------------------ tickets */

/** GET /api/admin/tickets?campaign=&status=&winners=&q=&page=&limit= */
exports.listTickets = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paging(req);
  const filter = {};

  if (req.query.campaign) {
    assertId(req.query.campaign, 'campaign id');
    filter.campaign = new mongoose.Types.ObjectId(req.query.campaign);
  }
  if (['simulated', 'paid', 'refunded'].includes(req.query.status)) filter.paymentStatus = req.query.status;
  if (req.query.winners === 'true') filter.isWinner = true;

  if (req.query.q && String(req.query.q).trim()) {
    const rx = new RegExp(escapeRegex(String(req.query.q).trim()), 'i');
    const matchingUsers = await User.find({ $or: [{ name: rx }, { email: rx }] })
      .select('_id')
      .limit(100)
      .lean();
    filter.$or = [{ code: rx }, { orderId: rx }, { user: { $in: matchingUsers.map((u) => u._id) } }];
  }

  const [tickets, total, summary] = await Promise.all([
    Ticket.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('user', 'name email')
      .populate('campaign', 'title')
      .lean(),
    Ticket.countDocuments(filter),
    Ticket.aggregate([
      { $match: filter },
      { $group: { _id: null, count: { $sum: 1 }, revenue: { $sum: '$pricePaid' }, winners: { $sum: { $cond: ['$isWinner', 1, 0] } } } },
    ]),
  ]);

  const s = summary[0] || { count: 0, revenue: 0, winners: 0 };

  res.json({
    tickets: tickets.map((t) => ({
      id: String(t._id),
      code: t.code,
      number: t.number,
      orderId: t.orderId,
      pricePaid: t.pricePaid,
      paymentStatus: t.paymentStatus,
      isWinner: t.isWinner,
      createdAt: t.createdAt,
      campaign: t.campaign ? { id: String(t.campaign._id), title: t.campaign.title } : null,
      user: t.user ? { id: String(t.user._id), name: t.user.name, email: t.user.email } : null,
    })),
    summary: { count: s.count, revenue: s.revenue, winners: s.winners },
    page,
    limit,
    total,
    pages: Math.max(1, Math.ceil(total / limit)),
  });
});

/* -------------------------------------------------------------------- draws */

/** GET /api/admin/draws - every draw run (or in progress) with its campaign. */
exports.listDraws = asyncHandler(async (_req, res) => {
  const draws = await Draw.find().sort({ createdAt: -1 }).limit(100).populate('campaign', 'title status').lean();
  res.json({
    draws: draws.map((d) => ({
      id: String(d._id),
      campaignId: d.campaign ? String(d.campaign._id) : null,
      campaignTitle: d.campaign ? d.campaign.title : '(deleted campaign)',
      campaignStatus: d.campaign ? d.campaign.status : null,
      status: d.status,
      totalTickets: d.totalTickets,
      winnersCount: Array.isArray(d.winners) ? d.winners.length : 0,
      startedAt: d.startedAt || null,
      completedAt: d.completedAt || null,
      createdAt: d.createdAt,
    })),
  });
});

/* ----------------------------------------------------------------- messages */

/** GET /api/admin/messages?status=&q=&page=&limit= */
exports.listMessages = asyncHandler(async (req, res) => {
  const { page, limit, skip } = paging(req, 15);
  const filter = {};
  if (['new', 'read', 'resolved'].includes(req.query.status)) filter.status = req.query.status;
  if (req.query.q && String(req.query.q).trim()) {
    const rx = new RegExp(escapeRegex(String(req.query.q).trim()), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { subject: rx }, { message: rx }];
  }

  const [messages, total, counts] = await Promise.all([
    ContactMessage.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    ContactMessage.countDocuments(filter),
    ContactMessage.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);
  const c = Object.fromEntries(counts.map((r) => [r._id, r.n]));

  res.json({
    messages,
    counts: { new: c.new || 0, read: c.read || 0, resolved: c.resolved || 0, all: (c.new || 0) + (c.read || 0) + (c.resolved || 0) },
    page,
    limit,
    total,
    pages: Math.max(1, Math.ceil(total / limit)),
  });
});

/** PATCH /api/admin/messages/:id  body: { status?, adminNote? } */
exports.updateMessage = asyncHandler(async (req, res) => {
  assertId(req.params.id, 'message id');
  const update = {};
  if (req.body.status !== undefined) {
    if (!['new', 'read', 'resolved'].includes(req.body.status)) throw new ApiError(400, 'Invalid status');
    update.status = req.body.status;
  }
  if (req.body.adminNote !== undefined) {
    update.adminNote = String(req.body.adminNote).slice(0, 1000);
  }
  if (Object.keys(update).length === 0) throw new ApiError(400, 'Nothing to update');

  const message = await ContactMessage.findByIdAndUpdate(req.params.id, { $set: update }, { new: true });
  if (!message) throw new ApiError(404, 'Message not found');
  res.json({ message });
});

/** POST /api/admin/messages/:id/reply  body: { body } - emails the reply to the person who wrote. */
exports.replyMessage = asyncHandler(async (req, res) => {
  assertId(req.params.id, 'message id');
  const text = String(req.body.body || '').trim();
  if (text.length < 2) throw new ApiError(400, 'Please write your reply first');
  if (text.length > 5000) throw new ApiError(400, 'The reply is too long (5000 characters at most)');

  const message = await ContactMessage.findById(req.params.id);
  if (!message) throw new ApiError(404, 'Message not found');

  // Awaited: a Vercel function stops as soon as it replies.
  const result = await sendContactReply({
    to: message.email,
    name: message.name,
    subject: message.subject,
    body: text,
    original: message.message,
    replyTo: req.user && req.user.email,
  });
  if (!result.ok) throw new ApiError(502, result.error);

  message.replies.push({ body: text, sentBy: req.user && req.user.email });
  message.status = 'resolved';
  await message.save();
  res.json({ ok: true, message });
});

/** DELETE /api/admin/messages/:id */
exports.deleteMessage = asyncHandler(async (req, res) => {
  assertId(req.params.id, 'message id');
  const message = await ContactMessage.findByIdAndDelete(req.params.id);
  if (!message) throw new ApiError(404, 'Message not found');
  res.json({ ok: true });
});
