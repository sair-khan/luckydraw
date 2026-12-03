'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

const winnerSchema = new Schema(
  {
    prizeTier: { type: Number, required: true },
    prizeName: { type: String, required: true },
    position: { type: Number, required: true }, // 1..quantity within the tier
    ticketNumber: { type: Number, required: true },
    ticketCode: { type: String },
    user: { type: Schema.Types.ObjectId, ref: 'User' },
    winnerDisplayName: { type: String }, // masked, e.g. "Sa*** K."
  },
  { _id: false }
);

const drawSchema = new Schema(
  {
    campaign: { type: Schema.Types.ObjectId, ref: 'Campaign', required: true, unique: true },

    status: {
      type: String,
      enum: ['scheduled', 'live', 'completed', 'failed'],
      default: 'scheduled',
      index: true,
    },

    startedAt: Date,
    completedAt: Date,

    // Inputs used for the draw (copied so results stay verifiable forever)
    totalTickets: { type: Number },
    publicEntropy: { type: String },
    algorithmVersion: { type: String },

    // Ordered best prize first. Matches output of provablyFair.selectWinners()
    winners: { type: [winnerSchema], default: [] },
  },
  { timestamps: true }
);

drawSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('Draw', drawSchema);
