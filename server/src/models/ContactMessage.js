'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

/** Messages sent through the public "Contact us" form. Managed from the admin panel. */
const contactMessageSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 160 },
    subject: { type: String, required: true, trim: true, maxlength: 140 },
    message: { type: String, required: true, trim: true, maxlength: 3000 },
    user: { type: Schema.Types.ObjectId, ref: 'User' }, // set when a logged-in user sent it
    status: { type: String, enum: ['new', 'read', 'resolved'], default: 'new', index: true },
    adminNote: { type: String, trim: true, maxlength: 1000, default: '' },
    replies: [
      {
        body: { type: String, maxlength: 5000 },
        sentAt: { type: Date, default: Date.now },
        sentBy: { type: String, maxlength: 160 },
        _id: false,
      },
    ],
  },
  { timestamps: true }
);

contactMessageSchema.index({ createdAt: -1 });

contactMessageSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = String(ret._id);
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('ContactMessage', contactMessageSchema);
