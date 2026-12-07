'use strict';

const mongoose = require('mongoose');
const PaymentMethod = require('../models/PaymentMethod');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { view, clean, importLegacyOnce } = require('../services/paymentMethodService');

function assertId(id) {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(404, 'Payment account not found');
}

/** GET /api/admin/payment-methods */
exports.adminList = asyncHandler(async (_req, res) => {
  await importLegacyOnce();
  const items = await PaymentMethod.find().sort({ sortOrder: 1, createdAt: 1 });
  res.json({ methods: items.map(view) });
});

/** POST /api/admin/payment-methods */
exports.create = asyncHandler(async (req, res) => {
  await importLegacyOnce();
  const data = clean(req.body);
  const count = await PaymentMethod.countDocuments();
  const created = await PaymentMethod.create({ ...data, isActive: req.body.isActive !== false, sortOrder: count });
  res.status(201).json({ method: view(created) });
});

/** PUT|PATCH /api/admin/payment-methods/:id  (full edit, or just { isActive } to show/hide) */
exports.update = asyncHandler(async (req, res) => {
  assertId(req.params.id);
  const method = await PaymentMethod.findById(req.params.id);
  if (!method) throw new ApiError(404, 'Payment account not found');

  const keys = Object.keys(req.body || {});
  if (keys.length > 0 && keys.every((k) => k === 'isActive')) {
    method.isActive = Boolean(req.body.isActive);
  } else {
    // Merge so a partial edit keeps the existing values; the type cannot change after creation.
    const data = clean({ ...view(method), ...req.body, type: method.type });
    method.set(data);
    if (req.body.isActive !== undefined) method.isActive = Boolean(req.body.isActive);
  }

  await method.save();
  res.json({ method: view(method) });
});

/** DELETE /api/admin/payment-methods/:id  (existing orders keep their own copy of the details) */
exports.remove = asyncHandler(async (req, res) => {
  assertId(req.params.id);
  const method = await PaymentMethod.findByIdAndDelete(req.params.id);
  if (!method) throw new ApiError(404, 'Payment account not found');
  res.json({ ok: true });
});
