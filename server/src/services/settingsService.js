'use strict';

const SiteSettings = require('../models/SiteSettings');
const { METHOD_TYPES } = require('../models/SiteSettings');
const ApiError = require('../utils/ApiError');

const str = (v, max = 200) => String(v == null ? '' : v).trim().slice(0, max);

/** Returns the single settings document, creating it with defaults on first use. */
async function getSettings() {
  let doc = await SiteSettings.findOne({ key: 'main' });
  if (!doc) {
    try {
      doc = await SiteSettings.create({ key: 'main' });
    } catch (err) {
      // Two requests raced to create it: the other one won, just load it.
      doc = await SiteSettings.findOne({ key: 'main' });
      if (!doc) throw err;
    }
  }
  return doc;
}

const contactView = (c) => ({
  email: c.email || '',
  phone: c.phone || '',
  whatsapp: c.whatsapp || '',
  address: c.address || '',
  hours: c.hours || '',
  facebook: c.facebook || '',
  instagram: c.instagram || '',
});

const methodView = (m) => ({
  type: m.type,
  enabled: Boolean(m.enabled),
  label: m.label || m.type,
  accountTitle: m.accountTitle || '',
  accountNumber: m.accountNumber || '',
  bankName: m.bankName || '',
  iban: m.iban || '',
  branch: m.branch || '',
  instructions: m.instructions || '',
});

const currencyView = (c) => ({
  code: c.code,
  name: c.name || c.code,
  symbol: c.symbol || c.code,
  rate: c.rate,
  enabled: Boolean(c.enabled),
});

/** Full settings for the admin editor. */
function adminView(s) {
  return {
    contact: contactView(s.contact),
    payments: {
      demoMode: Boolean(s.payments.demoMode),
      instructions: s.payments.instructions || '',
      methods: s.payments.methods.map(methodView),
    },
    currency: { base: s.currency.base, options: s.currency.options.map(currencyView) },
    updatedAt: s.updatedAt,
  };
}

/**
 * Public settings. Payment account details are only included for logged-in users,
 * so anonymous scrapers cannot harvest the admin's account numbers.
 */
function publicView(s, { includePayments }) {
  const methods = includePayments ? s.payments.methods.filter((m) => m.enabled).map(methodView) : [];
  return {
    contact: contactView(s.contact),
    payments: {
      demoMode: Boolean(s.payments.demoMode),
      instructions: includePayments ? s.payments.instructions || '' : '',
      methods,
    },
    currency: {
      base: s.currency.base,
      options: s.currency.options.filter((c) => c.enabled).map(currencyView),
    },
  };
}

/** Validates + applies an admin update. Throws ApiError(400) with a helpful message. */
function applyUpdate(doc, body) {
  const { contact, payments, currency } = body || {};

  if (contact) {
    const email = str(contact.email, 160);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(400, 'Contact email is not valid');
    doc.contact = {
      email,
      phone: str(contact.phone, 40),
      whatsapp: str(contact.whatsapp, 40),
      address: str(contact.address, 300),
      hours: str(contact.hours, 120),
      facebook: str(contact.facebook, 200),
      instagram: str(contact.instagram, 200),
    };
  }

  if (payments) {
    if (payments.demoMode !== undefined) doc.payments.demoMode = Boolean(payments.demoMode);
    if (payments.instructions !== undefined) doc.payments.instructions = str(payments.instructions, 500);

    if (Array.isArray(payments.methods)) {
      const next = METHOD_TYPES.map((type) => {
        const m = payments.methods.find((x) => x && x.type === type) || {};
        const isBank = type === 'bank';
        const method = {
          type,
          enabled: Boolean(m.enabled),
          label: str(m.label, 60) || (isBank ? 'Bank transfer' : type === 'easypaisa' ? 'Easypaisa' : 'JazzCash'),
          accountTitle: str(m.accountTitle, 100),
          accountNumber: str(m.accountNumber, 60),
          bankName: isBank ? str(m.bankName, 100) : '',
          iban: isBank ? str(m.iban, 40) : '',
          branch: isBank ? str(m.branch, 100) : '',
          instructions: str(m.instructions, 300),
        };
        if (method.enabled) {
          if (!method.accountTitle) throw new ApiError(400, `${method.label}: enter the account title, or turn it off`);
          if (!method.accountNumber && !method.iban) {
            throw new ApiError(400, `${method.label}: enter the account number, or turn it off`);
          }
        }
        return method;
      });
      doc.payments.methods = next;
    }
  }

  if (currency) {
    const options = Array.isArray(currency.options) ? currency.options : [];
    if (options.length === 0) throw new ApiError(400, 'Add at least one currency');
    if (options.length > 15) throw new ApiError(400, 'Too many currencies (maximum 15)');

    const seen = new Set();
    const clean = options.map((o) => {
      const code = str(o.code, 3).toUpperCase();
      if (!/^[A-Z]{3}$/.test(code)) throw new ApiError(400, `"${o.code}" is not a valid 3-letter currency code`);
      if (seen.has(code)) throw new ApiError(400, `Currency ${code} is listed twice`);
      seen.add(code);
      const rate = Number(o.rate);
      if (!Number.isFinite(rate) || rate <= 0) throw new ApiError(400, `${code}: exchange rate must be greater than 0`);
      return {
        code,
        name: str(o.name, 60) || code,
        symbol: str(o.symbol, 6) || code,
        rate,
        enabled: o.enabled !== false,
      };
    });

    const base = str(currency.base, 3).toUpperCase();
    const baseOpt = clean.find((c) => c.code === base);
    if (!baseOpt) throw new ApiError(400, 'The base currency must be one of the listed currencies');
    baseOpt.rate = 1; // the base currency is always 1:1 with itself
    baseOpt.enabled = true;

    doc.currency = { base, options: clean };
  }
}

module.exports = { getSettings, adminView, publicView, applyUpdate };
