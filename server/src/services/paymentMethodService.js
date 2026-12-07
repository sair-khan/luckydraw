'use strict';

const mongoose = require('mongoose');
const PaymentMethod = require('../models/PaymentMethod');
const ApiError = require('../utils/ApiError');
const { getSettings } = require('./settingsService');

const TYPES = ['bank', 'easypaisa', 'jazzcash'];
const DEFAULT_TITLE = { bank: 'Bank transfer', easypaisa: 'Easypaisa', jazzcash: 'JazzCash' };

const str = (v, max = 200) => String(v == null ? '' : v).trim().slice(0, max);

/** Shape sent to the browser (admin and buyers). */
const view = (m) => ({
  id: String(m._id),
  type: m.type,
  label: m.title,
  accountTitle: m.accountTitle || '',
  accountNumber: m.accountNumber || '',
  bankName: m.bankName || '',
  iban: m.iban || '',
  branch: m.branch || '',
  instructions: m.instructions || '',
  isActive: m.isActive !== false,
});

/** Validates the admin's form and returns the clean fields to store. */
function clean(body) {
  const type = str(body.type, 20).toLowerCase();
  if (!TYPES.includes(type)) throw new ApiError(400, 'Choose Bank, Easypaisa or JazzCash');
  const isBank = type === 'bank';

  const out = {
    type,
    title: str(body.label != null ? body.label : body.title, 80) || DEFAULT_TITLE[type],
    accountTitle: str(body.accountTitle, 100),
    accountNumber: str(body.accountNumber, 60),
    bankName: isBank ? str(body.bankName, 100) : '',
    iban: isBank ? str(body.iban, 40) : '',
    branch: isBank ? str(body.branch, 100) : '',
    instructions: str(body.instructions, 300),
  };

  if (out.accountTitle.length < 2) throw new ApiError(400, 'Enter the account holder name (account title)');
  if (!out.accountNumber) {
    throw new ApiError(400, isBank ? 'Enter the bank account number' : 'Enter the mobile account number');
  }
  if (isBank && !out.bankName) throw new ApiError(400, 'Enter the bank name');
  if (out.title.length < 2) throw new ApiError(400, 'Enter a name for this account');
  return out;
}

/**
 * One-time move of accounts that were saved in the old Settings form into the new collection,
 * so nothing the admin already entered is lost. The old slots are switched off afterwards so
 * this never runs twice.
 */
let importing = null;
function importLegacyOnce() {
  if (!importing) {
    importing = (async () => {
      if ((await PaymentMethod.estimatedDocumentCount()) > 0) return;
      const settings = await getSettings();
      const legacy = settings.payments.methods.filter(
        (m) => m.enabled && m.accountTitle && (m.accountNumber || m.iban)
      );
      if (legacy.length === 0) return;
      await PaymentMethod.insertMany(
        legacy.map((m, i) => ({
          type: m.type,
          title: m.label || DEFAULT_TITLE[m.type],
          accountTitle: m.accountTitle,
          accountNumber: m.accountNumber || m.iban,
          bankName: m.bankName || undefined,
          iban: m.iban || undefined,
          branch: m.branch || undefined,
          instructions: m.instructions || undefined,
          isActive: true,
          sortOrder: i,
        }))
      );
      settings.payments.methods.forEach((m) => {
        m.enabled = false;
      });
      await settings.save();
    })().catch((err) => {
      console.error('[payments] legacy import failed:', err.message);
    });
  }
  return importing;
}

/** Accounts buyers can pay to (only sent to logged-in users). */
async function activePublic() {
  await importLegacyOnce();
  const items = await PaymentMethod.find({ isActive: true }).sort({ sortOrder: 1, createdAt: 1 });
  return items.map(view);
}

/** Finds the account an order is placed against (by id, or by type for older clients). */
async function findActive(methodId, type) {
  await importLegacyOnce();
  if (methodId && mongoose.isValidObjectId(methodId)) {
    return PaymentMethod.findOne({ _id: methodId, isActive: true });
  }
  if (type) {
    return PaymentMethod.findOne({ type: String(type), isActive: true }).sort({ sortOrder: 1, createdAt: 1 });
  }
  return null;
}

module.exports = { view, clean, importLegacyOnce, activePublic, findActive };
