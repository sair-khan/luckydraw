'use strict';

const asyncHandler = require('../utils/asyncHandler');
const { getSettings, adminView, publicView, applyUpdate } = require('../services/settingsService');
const { activePublic } = require('../services/paymentMethodService');

/** GET /api/settings/public  (optionalAuth: payment accounts only for logged-in users) */
exports.getPublic = asyncHandler(async (req, res) => {
  const settings = await getSettings();
  const out = publicView(settings, { includePayments: Boolean(req.user) });
  // The accounts buyers can pay to come from the Payment accounts page (logged-in users only).
  if (req.user) out.payments.methods = await activePublic();
  res.json(out);
});

/** GET /api/admin/settings */
exports.adminGet = asyncHandler(async (_req, res) => {
  res.json(adminView(await getSettings()));
});

/** PUT /api/admin/settings */
exports.adminUpdate = asyncHandler(async (req, res) => {
  const settings = await getSettings();
  applyUpdate(settings, req.body);
  await settings.save();
  res.json(adminView(settings));
});
