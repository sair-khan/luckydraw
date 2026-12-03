'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

const METHOD_TYPES = ['bank', 'easypaisa', 'jazzcash', 'other'];

/**
 * An account the ADMIN owns and receives money in (bank account, EasyPaisa or JazzCash wallet).
 * Players see these details at checkout, send the money, then submit proof of payment.
 */
const paymentMethodSchema = new Schema(
  {
    type: { type: String, enum: METHOD_TYPES, required: true },
    title: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 }, // shown to players
    accountTitle: { type: String, trim: true, maxlength: 100 }, // account holder name
    accountNumber: { type: String, required: true, trim: true, maxlength: 80 }, // account / wallet number
    bankName: { type: String, trim: true, maxlength: 100 },
    iban: { type: String, trim: true, maxlength: 60 },
    branch: { type: String, trim: true, maxlength: 100 },
    instructions: { type: String, trim: true, maxlength: 600 },
    currency: { type: String, uppercase: true, trim: true, minlength: 3, maxlength: 3, default: 'PKR' },
    isActive: { type: Boolean, default: true, index: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

paymentMethodSchema.index({ isActive: 1, sortOrder: 1 });

paymentMethodSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = String(ret._id);
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('PaymentMethod', paymentMethodSchema);
module.exports.METHOD_TYPES = METHOD_TYPES;
