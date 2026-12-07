'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

/** One row for every payment attempt through the TEST gateway. Only admins can list them. */
const paymentRecordSchema = new Schema(
  {
    gatewayRef: { type: String, required: true, unique: true },
    orderId: { type: String, required: true, index: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    campaign: { type: Schema.Types.ObjectId, ref: 'Campaign', required: true },
    methodLabel: String,
    amount: { type: Number, required: true },
    currency: { type: String, required: true },
    result: { type: String, enum: ['success', 'failed'], required: true },
    ticketsIssued: { type: Number, default: 0 },
    note: String,
  },
  { timestamps: true }
);

paymentRecordSchema.index({ createdAt: -1 });

module.exports = mongoose.model('PaymentRecord', paymentRecordSchema);
