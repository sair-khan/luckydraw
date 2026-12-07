'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

const ORDER_STATUS = ['pending', 'submitted', 'processing', 'approved', 'rejected', 'cancelled'];

/**
 * A ticket order paid manually (bank transfer / Easypaisa / JazzCash).
 *
 *   pending    -> order placed, waiting for the buyer to pay and send proof
 *   submitted  -> buyer sent the transaction details, waiting for the admin
 *   processing -> (internal, a few ms) admin approval in progress
 *   approved   -> admin verified the money; tickets were issued; slip available
 *   rejected   -> admin could not verify the payment
 *   cancelled  -> buyer cancelled before approval
 *
 * Ticket numbers are only reserved at approval time, so unpaid orders never
 * block inventory and numbers stay contiguous for the provably fair draw.
 */
const orderSchema = new Schema(
  {
    orderId: { type: String, required: true, unique: true }, // also the payment reference the buyer writes in the transfer note
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    campaign: { type: Schema.Types.ObjectId, ref: 'Campaign', required: true, index: true },

    // Details the buyer typed on the Buy Ticket page.
    contact: {
      name: { type: String, trim: true, maxlength: 100 },
      accountNumber: { type: String, trim: true, maxlength: 40 }, // the buyer's own account / wallet number
      phone: { type: String, trim: true, maxlength: 30 }, // only on orders placed before accountNumber replaced it
      whatsapp: { type: String, trim: true, maxlength: 20 }, // "+923001234567": the confirmation is sent here
    },

    // Result of the automatic WhatsApp confirmation (shown to admins, who can resend it).
    whatsappNotice: {
      status: { type: String, enum: ['sent', 'failed', 'skipped'] },
      at: Date,
      error: String,
      messageId: String,
    },

    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 }, // in the base currency
    baseAmount: { type: Number, required: true, min: 0 }, // quantity * unitPrice, base currency
    baseCurrency: { type: String, required: true },

    // What the buyer is asked to pay: converted with the admin's rate at order time (snapshot).
    currency: {
      code: { type: String, required: true },
      rate: { type: Number, required: true },
      amount: { type: Number, required: true },
    },

    // Snapshot of the account the buyer was told to pay.
    method: {
      type: { type: String, required: true },
      label: String,
      accountTitle: String,
      accountNumber: String,
      bankName: String,
      iban: String,
      branch: String,
      instructions: String,
    },

    status: { type: String, enum: ORDER_STATUS, default: 'pending', index: true },

    proof: {
      txnId: { type: String, index: true },
      senderBank: String,
      senderName: String,
      senderAccount: String,
      note: String,
      submittedAt: Date,
    },

    review: {
      by: { type: Schema.Types.ObjectId, ref: 'User' },
      at: Date,
      reason: String,
    },

    receiptNo: { type: String, index: true, sparse: true },
    successTxnId: { type: String, unique: true, sparse: true }, // our own unique ID, one per payment order
    firstNumber: Number,
    lastNumber: Number,
    approvedAt: Date,
    isTest: { type: Boolean, default: false }, // paid through the TEST gateway, no real money
  },
  { timestamps: true }
);

orderSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('Order', orderSchema);
module.exports.ORDER_STATUS = ORDER_STATUS;
