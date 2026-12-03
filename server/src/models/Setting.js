'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

const currencySchema = new Schema(
  {
    code: { type: String, required: true, uppercase: true, trim: true, match: /^[A-Z]{3}$/ },
    name: { type: String, trim: true, maxlength: 60, default: '' },
    symbol: { type: String, trim: true, maxlength: 6, default: '' },
    rate: { type: Number, required: true, min: 0 }, // units of this currency per 1 unit of the base currency
    enabled: { type: Boolean, default: true },
  },
  { _id: false }
);

const faqSchema = new Schema(
  {
    question: { type: String, required: true, trim: true, maxlength: 300 },
    answer: { type: String, required: true, trim: true, maxlength: 2000 },
  },
  { _id: false }
);

const stepSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    text: { type: String, required: true, trim: true, maxlength: 500 },
  },
  { _id: false }
);

const DEFAULTS = {
  siteName: 'Markhor LuckDraw',
  tagline: 'Provably fair lucky draws',
  heroTitle: 'Win big. Verify every draw yourself.',
  heroSubtitle:
    'Every draw is locked with a cryptographic commitment before tickets go on sale. After the draw, the secret is revealed so anyone can prove the winners were never rigged.',
  footerText: '',
  baseCurrency: 'PKR',
  // Approximate starting rates (per 1 PKR). Update them in Admin > Currency or press "Refresh live rates".
  currencies: [
    { code: 'PKR', name: 'Pakistani Rupee', symbol: 'Rs', rate: 1, enabled: true },
    { code: 'USD', name: 'US Dollar', symbol: '$', rate: 0.0036, enabled: true },
    { code: 'EUR', name: 'Euro', symbol: '€', rate: 0.0031, enabled: true },
    { code: 'GBP', name: 'British Pound', symbol: '£', rate: 0.0027, enabled: true },
    { code: 'AED', name: 'UAE Dirham', symbol: 'AED', rate: 0.0132, enabled: true },
    { code: 'SAR', name: 'Saudi Riyal', symbol: 'SAR', rate: 0.0135, enabled: true },
    { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', rate: 0.0259, enabled: true },
  ],
  howItWorks: [
    { title: 'Create a free account', text: 'Sign up with your email. It only takes a minute.' },
    {
      title: 'Pick a draw and buy tickets',
      text: 'Choose a lucky draw, select how many tickets you want and pick a payment method: bank transfer, EasyPaisa or JazzCash.',
    },
    {
      title: 'Send your payment proof',
      text: 'Send the exact amount, then enter your transaction ID (and a screenshot). Our team checks it and issues your tickets and payment slip.',
    },
    {
      title: 'Watch live and verify',
      text: 'Ticket holders watch the draw live. Afterwards you can verify in your own browser that the result was fair.',
    },
  ],
  faqs: [
    {
      question: 'How do I know the draw is not rigged?',
      answer:
        'Before any ticket is sold, a secret seed is created and only its SHA-256 fingerprint is published. When sales close, the ticket count and a public random value (drand or Bitcoin) are locked. After the draw the secret seed is revealed, so anyone can recompute the winners and confirm nothing was changed.',
    },
    {
      question: 'How do I pay for tickets?',
      answer:
        'Choose a payment method at checkout. You will see our account details and the exact amount. Send the money from your bank app, EasyPaisa or JazzCash, then enter the transaction ID and upload a screenshot.',
    },
    {
      question: 'When do I receive my tickets?',
      answer:
        'As soon as our team verifies your payment. You will see your tickets and a printable payment slip on your order page.',
    },
    {
      question: 'Can I pay in a different currency?',
      answer:
        'Yes. Use the currency switcher in the top bar to see prices in your currency. The amount you send is shown in the currency of the payment account you choose, converted at the current rate.',
    },
    {
      question: 'What if my payment is rejected or the draw is cancelled?',
      answer:
        'If a payment cannot be verified, your order is rejected with a reason. If a draw is cancelled, or sales close before your payment was approved, your order is marked for refund and the amount is returned to you.',
    },
    {
      question: 'How do I get my prize?',
      answer:
        'Winners are contacted using the email and phone number on their account. Keep your profile up to date so we can reach you.',
    },
  ],
  about:
    'We run transparent lucky draws where nothing is hidden. Every draw uses a provably fair method: the result is decided by mathematics and public randomness, not by the organizers. You can watch the draw live and verify the outcome yourself.',
  terms:
    '1. You must be 18 or older to take part.\n2. A ticket is issued only after your payment has been verified.\n3. Each ticket has a unique number and an equal chance to win.\n4. Winners are selected by the provably fair method described on this site.\n5. If a draw is cancelled before it is held, all verified payments are refunded.\n6. Prizes are delivered to the winner after identity verification.',
};

const settingSchema = new Schema(
  {
    key: { type: String, default: 'site', unique: true },

    siteName: { type: String, trim: true, maxlength: 80, default: DEFAULTS.siteName },
    tagline: { type: String, trim: true, maxlength: 160, default: DEFAULTS.tagline },
    heroTitle: { type: String, trim: true, maxlength: 160, default: DEFAULTS.heroTitle },
    heroSubtitle: { type: String, trim: true, maxlength: 400, default: DEFAULTS.heroSubtitle },
    footerText: { type: String, trim: true, maxlength: 300, default: DEFAULTS.footerText },

    contact: {
      email: { type: String, trim: true, default: '' },
      phone: { type: String, trim: true, default: '' },
      whatsapp: { type: String, trim: true, default: '' },
      address: { type: String, trim: true, default: '' },
      hours: { type: String, trim: true, default: '' },
    },
    social: {
      facebook: { type: String, trim: true, default: '' },
      instagram: { type: String, trim: true, default: '' },
      youtube: { type: String, trim: true, default: '' },
      x: { type: String, trim: true, default: '' },
      tiktok: { type: String, trim: true, default: '' },
    },

    announcement: {
      enabled: { type: Boolean, default: false },
      text: { type: String, trim: true, maxlength: 300, default: '' },
      tone: { type: String, enum: ['info', 'success', 'warning'], default: 'info' },
    },
    maintenance: {
      enabled: { type: Boolean, default: false },
      message: { type: String, trim: true, maxlength: 300, default: 'Ticket sales are paused for a short maintenance. Please check back soon.' },
    },

    about: { type: String, trim: true, maxlength: 5000, default: DEFAULTS.about },
    terms: { type: String, trim: true, maxlength: 8000, default: DEFAULTS.terms },
    howItWorks: { type: [stepSchema], default: () => DEFAULTS.howItWorks },
    faqs: { type: [faqSchema], default: () => DEFAULTS.faqs },

    baseCurrency: { type: String, uppercase: true, trim: true, default: DEFAULTS.baseCurrency },
    currencies: { type: [currencySchema], default: () => DEFAULTS.currencies },
    ratesUpdatedAt: { type: Date },

    checkout: {
      orderExpiryMinutes: { type: Number, default: 60, min: 5, max: 10080 }, // unpaid orders expire after this
      reviewGraceMinutes: { type: Number, default: 120, min: 0, max: 1440 }, // keep sales open after the deadline while paid orders await review
      requireProof: { type: Boolean, default: true },
      autoApprove: { type: Boolean, default: false }, // DEMO ONLY: issue tickets instantly without checking payment
      instructions: { type: String, trim: true, maxlength: 800, default: '' },
    },
  },
  { timestamps: true }
);

/** The single settings document (created with defaults on first use). */
settingSchema.statics.get = async function getSettings() {
  let doc = await this.findOne({ key: 'site' });
  if (!doc) {
    try {
      doc = await this.create({ key: 'site' });
    } catch (err) {
      if (err.code !== 11000) throw err;
      doc = await this.findOne({ key: 'site' });
    }
  }
  return doc;
};

module.exports = mongoose.model('Setting', settingSchema);
module.exports.DEFAULTS = DEFAULTS;
