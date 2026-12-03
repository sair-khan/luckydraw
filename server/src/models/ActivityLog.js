'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

/** Audit trail of everything admins change. */
const activityLogSchema = new Schema(
  {
    actor: { type: Schema.Types.ObjectId, ref: 'User' },
    actorName: { type: String, trim: true, maxlength: 120 },
    action: { type: String, required: true, trim: true, maxlength: 60, index: true }, // e.g. order.approve
    entity: { type: String, trim: true, maxlength: 40 }, // e.g. order, campaign, user, settings
    entityId: { type: String, trim: true, maxlength: 60 },
    summary: { type: String, trim: true, maxlength: 400 },
    ip: { type: String, trim: true, maxlength: 60 },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

activityLogSchema.index({ createdAt: -1 });

activityLogSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = String(ret._id);
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('ActivityLog', activityLogSchema);
