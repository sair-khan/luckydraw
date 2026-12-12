'use strict';

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    password: { type: String, required: true, minlength: 8, select: false },
    // Last WhatsApp number the customer used when buying tickets ("+923001234567"); pre-fills the buy form.
    whatsapp: { type: String, trim: true, maxlength: 20 },
    // Set at sign-up and confirmed with a one-time code sent to that number.
    whatsappVerified: { type: Boolean, default: false },
    // How the person signed up and where the verification code was sent: email, WhatsApp or SMS.
    signupMethod: { type: String, enum: ['email', 'whatsapp', 'sms'] },
    // true only between sign-up and the first successful code check. Such an account cannot log in yet.
    // (Accounts created before this feature have false, so they keep working.)
    pendingVerification: { type: Boolean, default: false },
    role: { type: String, enum: ['user', 'admin'], default: 'user', index: true },
    // Admins can suspend accounts; suspended users cannot log in or use existing tokens.
    isActive: { type: Boolean, default: true, index: true },
    lastLoginAt: { type: Date },
    // Brute-force protection: too many wrong passwords lock the account for a short time.
    loginAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date },
  },
  { timestamps: true }
);

// A verified WhatsApp number can belong to one account only.
userSchema.index({ whatsapp: 1 }, { unique: true, partialFilterExpression: { whatsappVerified: true } });

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  return next();
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.password;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('User', userSchema);
