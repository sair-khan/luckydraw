'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

const ticketSchema = new Schema(
  {
    campaign: { type: Schema.Types.ObjectId, ref: 'Campaign', required: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },

    // Sequential number inside the campaign (1..maxTickets). This is the value the
    // provably fair engine draws from.
    number: { type: Number, required: true, min: 1 },

    // Human-friendly code shown to the user, e.g. LD-000042
    code: { type: String, required: true },

    // Simulated checkout
    orderId: { type: String, required: true, index: true },
    pricePaid: { type: Number, required: true, min: 0 },
    paymentStatus: { type: String, enum: ['simulated', 'paid', 'refunded'], default: 'simulated' },

    isWinner: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// A ticket number can exist only once per campaign.
ticketSchema.index({ campaign: 1, number: 1 }, { unique: true });
// Fast "does this user hold a ticket for this draw?" gatekeeper lookup.
ticketSchema.index({ campaign: 1, user: 1 });
ticketSchema.index({ user: 1, createdAt: -1 });

ticketSchema.statics.formatCode = function formatCode(number) {
  return `LD-${String(number).padStart(6, '0')}`;
};

ticketSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Ticket', ticketSchema);
