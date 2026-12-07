'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

const METHOD_TYPES = ['bank', 'easypaisa', 'jazzcash'];

const methodSchema = new Schema(
  {
    type: { type: String, enum: METHOD_TYPES, required: true },
    enabled: { type: Boolean, default: false },
    label: { type: String, trim: true, maxlength: 60 },
    accountTitle: { type: String, trim: true, maxlength: 100 },
    accountNumber: { type: String, trim: true, maxlength: 60 },
    bankName: { type: String, trim: true, maxlength: 100 }, // bank transfer only
    iban: { type: String, trim: true, maxlength: 40 }, // bank transfer only
    branch: { type: String, trim: true, maxlength: 100 }, // bank transfer only
    instructions: { type: String, trim: true, maxlength: 300 },
  },
  { _id: false }
);

const currencySchema = new Schema(
  {
    code: { type: String, required: true, uppercase: true, trim: true, match: /^[A-Z]{3}$/ },
    name: { type: String, trim: true, maxlength: 60 },
    symbol: { type: String, trim: true, maxlength: 6 },
    // Units of this currency per 1 unit of the base currency (base itself is always 1).
    rate: { type: Number, required: true, min: 0.0000001, default: 1 },
    enabled: { type: Boolean, default: true },
  },
  { _id: false }
);

const defaultMethods = () => [
  { type: 'bank', enabled: false, label: 'Bank transfer', accountTitle: '', accountNumber: '', bankName: '', iban: '', branch: '', instructions: '' },
  { type: 'easypaisa', enabled: false, label: 'Easypaisa', accountTitle: '', accountNumber: '', instructions: '' },
  { type: 'jazzcash', enabled: false, label: 'JazzCash', accountTitle: '', accountNumber: '', instructions: '' },
];

// Indicative rates only - the admin keeps them up to date from the settings page.
const defaultCurrencies = () => [
  { code: 'PKR', name: 'Pakistani Rupee', symbol: 'Rs', rate: 1, enabled: true },
  { code: 'USD', name: 'US Dollar', symbol: '$', rate: 0.0036, enabled: true },
  { code: 'EUR', name: 'Euro', symbol: 'EUR', rate: 0.0033, enabled: true },
  { code: 'GBP', name: 'British Pound', symbol: 'GBP', rate: 0.0028, enabled: true },
  { code: 'AED', name: 'UAE Dirham', symbol: 'AED', rate: 0.0132, enabled: true },
  { code: 'SAR', name: 'Saudi Riyal', symbol: 'SAR', rate: 0.0135, enabled: true },
];

/** Single-document site configuration (key = "main"), editable by admins. */
const siteSettingsSchema = new Schema(
  {
    key: { type: String, default: 'main', unique: true },

    contact: {
      email: { type: String, trim: true, maxlength: 160, default: '' },
      phone: { type: String, trim: true, maxlength: 40, default: '' },
      whatsapp: { type: String, trim: true, maxlength: 40, default: '' },
      address: { type: String, trim: true, maxlength: 300, default: '' },
      hours: { type: String, trim: true, maxlength: 120, default: 'Mon - Sat, 10:00 - 18:00' },
      facebook: { type: String, trim: true, maxlength: 200, default: '' },
      instagram: { type: String, trim: true, maxlength: 200, default: '' },
    },

    payments: {
      // true  = instant simulated checkout (for demos/testing)
      // false = real manual payments: buyer pays to the admin's accounts, admin approves
      demoMode: { type: Boolean, default: false },
      instructions: { type: String, trim: true, maxlength: 500, default: '' },
      methods: { type: [methodSchema], default: defaultMethods },
    },

    currency: {
      base: { type: String, uppercase: true, trim: true, default: 'PKR' },
      options: { type: [currencySchema], default: defaultCurrencies },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SiteSettings', siteSettingsSchema);
module.exports.METHOD_TYPES = METHOD_TYPES;
