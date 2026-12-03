'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

/**
 * Order lifecycle (manual payment verification):
 *
 *   awaiting_payment --(player sends proof)--> submitted --(admin approves)--> approved   (tickets issued)
 *        |                                         |
 *        |--(timeout)--> expired                   |--(admin rejects)--> rejected
 *        |--(player cancels)--> cancelled          |--(sales close / campaign cancelled)--> refund_due --> refunded
 *
 * "approving" is a short internal lock while tickets are being issued.
 * Tickets (and their numbers) exist ONLY for approved orders.
 */
const ORDER_STATUS = [
  'awaiting_payment',
  'submitted',
  'approving',
  'approved',
  'rejected',
  'expired',
  'cancelled',
  'refund_due',
  'refunded',
];

const methodSnapshotSchema = new Schema(
  {
    type: String,
    title: String,
    accountTitle: String,
    accountNumber: String,
    bankName: String,
    iban: String,
    branch: String,
    instructions: String,
  },
  { _id: false }
);

const proofSchema = new Schema(
  {
    transactionId: { type: String, trim: true, uppercase: true, maxlength: 60, index: true },
    senderName: { type: String, trim: true, maxlength: 80 },
    senderAccount: { type: String, trim: true, maxlength: 60 },
    note: { type: String, trim: true, maxlength: 500 },
    screenshot: { type: String, select: false }, // data URL, only loaded on request
    hasScreenshot: { type: Boolean, default: false },
    submittedAt: Date,
  },
  { _id: false }
);

const orderSchema = new Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    campaign: { type: Schema.Types.ObjectId, ref: 'Campaign', required: true, index: true },

    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 }, // in the campaign currency
    currency: { type: String, required: true, uppercase: true }, // campaign currency
    amount: { type: Number, required: true, min: 0 }, // quantity * unitPrice, campaign currency

    // What the player actually has to send, in the payment method's currency.
    paymentMethod: { type: Schema.Types.ObjectId, ref: 'PaymentMethod' },
    method: { type: methodSnapshotSchema }, // snapshot: later edits to the account do not change old orders
    payCurrency: { type: String, uppercase: true },
    payAmount: { type: Number },
    exchangeRate: { type: Number }, // campaign currency -> pay currency at order time

    status: { type: String, enum: ORDER_STATUS, default: 'awaiting_payment', index: true },
    proof: { type: proofSchema, default: () => ({}) },
    expiresAt: { type: Date },

    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: Date,
    rejectReason: { type: String, trim: true, maxlength: 300 },
    adminNote: { type: String, trim: true, maxlength: 500 },

    approvedAt: Date,
    refundedAt: Date,
    firstTicket: Number,
    lastTicket: Number,
  },
  { timestamps: true }
);

orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ campaign: 1, status: 1 });
orderSchema.index({ status: 1, expiresAt: 1 });

module.exports = mongoose.model('Order', orderSchema);
module.exports.ORDER_STATUS = ORDER_STATUS;
