'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

/**
 * One-time verification code for a new account (one record per user and purpose).
 * Only a keyed hash of the code is stored, never the code itself.
 *
 *   codeExpiresAt : the code stops working after this time (10 minutes)
 *   expiresAt     : the whole record is deleted by MongoDB after this time (1 hour). It keeps the
 *                   "codes sent this hour" counter alive so people cannot request codes endlessly.
 */
const otpSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    purpose: { type: String, enum: ['signup'], default: 'signup' },
    target: { type: String }, // the WhatsApp number the code was meant for
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 }, // wrong guesses for the current code
    sendCount: { type: Number, default: 0 }, // codes sent in the current hour
    windowStart: { type: Date, required: true },
    lastSentAt: { type: Date, required: true },
    codeExpiresAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

otpSchema.index({ user: 1, purpose: 1 }, { unique: true });
otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('Otp', otpSchema);
