'use strict';

const crypto = require('crypto');
const config = require('../config/env');
const Otp = require('../models/Otp');
const ApiError = require('../utils/ApiError');
const wa = require('./whatsappService');
const sms = require('./smsService');
const { sendOtpEmailResult } = require('./notificationService');

const CODE_TTL_MS = 10 * 60 * 1000;
const RECORD_TTL_MS = 60 * 60 * 1000;
const COOLDOWN_MS = 60 * 1000;
const MAX_SENDS_PER_HOUR = 5;
const MAX_ATTEMPTS = 5;

const hash = (code, userId) =>
  crypto.createHmac('sha256', String(config.jwtSecret)).update(`${userId}:${code}`).digest('hex');

/**
 * Sends the code. Returns { sent, problems }: the channels it went out on, and the reason for every channel
 * that failed. Throws 503 (with the reason) if nothing could deliver it.
 */
async function deliver(user, code) {
  const mode = String(process.env.OTP_CHANNEL || 'auto').toLowerCase(); // auto | whatsapp | email | both
  const sent = [];
  const problems = [];

  const track = (channel, label, r) => {
    if (r.status === 'sent') sent.push(channel);
    else problems.push(`${label}: ${r.error || 'not sent'}`);
  };

  const viaWhatsapp = async () => track('whatsapp', 'WhatsApp', await wa.sendOtp(user.whatsapp, code));
  const viaEmail = async () => track('email', 'Email', await sendOtpEmailResult(user.email, user.name, code));
  const viaSms = async () => track('sms', 'SMS', await sms.sendOtp(user.whatsapp, code));

  // The method chosen at sign-up decides where the code goes. Older accounts use OTP_CHANNEL.
  if (user.signupMethod === 'email') await viaEmail();
  else if (user.signupMethod === 'whatsapp') await viaWhatsapp();
  else if (user.signupMethod === 'sms') await viaSms();
  else if (mode === 'whatsapp') await viaWhatsapp();
  else if (mode === 'email') await viaEmail();
  else if (mode === 'both') {
    await viaWhatsapp();
    await viaEmail();
  } else {
    await viaWhatsapp();
    if (!sent.length) await viaEmail();
  }

  if (problems.length) console.warn(`[otp] could not deliver: ${problems.join(' | ')}`);

  if (!sent.length && process.env.NODE_ENV !== 'production') {
    console.log(`[otp] DEV ONLY - verification code for ${user.email} / ${user.whatsapp}: ${code}`);
    sent.push('console');
  }
  if (!sent.length) {
    throw new ApiError(503, `We could not send the verification code. ${problems.join(' ')}`.trim());
  }
  return { sent, problems };
}

/** Creates and sends a fresh code, enforcing cooldown and hourly limits. */
async function issueCode(user) {
  const now = new Date();
  const existing = await Otp.findOne({ user: user._id, purpose: 'signup' });

  let sendCount = 1;
  let windowStart = now;
  if (existing) {
    const wait = COOLDOWN_MS - (now - existing.lastSentAt);
    if (wait > 0) {
      throw new ApiError(429, `Please wait ${Math.ceil(wait / 1000)} seconds before asking for another code.`);
    }
    if (now - existing.windowStart < RECORD_TTL_MS) {
      if (existing.sendCount >= MAX_SENDS_PER_HOUR) {
        throw new ApiError(429, 'Too many codes requested. Please try again in an hour.');
      }
      sendCount = existing.sendCount + 1;
      windowStart = existing.windowStart;
    }
  }

  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await Otp.findOneAndUpdate(
    { user: user._id, purpose: 'signup' },
    {
      $set: {
        target: user.signupMethod === 'email' ? user.email : user.whatsapp,
        codeHash: hash(code, user._id),
        attempts: 0,
        sendCount,
        windowStart,
        lastSentAt: now,
        codeExpiresAt: new Date(now.getTime() + CODE_TTL_MS),
        expiresAt: new Date(windowStart.getTime() + RECORD_TTL_MS),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  try {
    return await deliver(user, code);
  } catch (err) {
    // Delivery failed: let the person retry immediately.
    await Otp.updateOne({ user: user._id, purpose: 'signup' }, { $set: { lastSentAt: new Date(0) } });
    throw err;
  }
}

/** Throws unless the code is right. Deletes the record on success. */
async function checkCode(user, rawCode) {
  const code = String(rawCode || '').replace(/\D/g, '').slice(0, 6);
  const rec = await Otp.findOne({ user: user._id, purpose: 'signup' });
  if (!rec || rec.codeExpiresAt < new Date()) {
    throw new ApiError(400, 'This code has expired. Please request a new one.');
  }
  if (rec.attempts >= MAX_ATTEMPTS) {
    throw new ApiError(429, 'Too many wrong attempts. Please request a new code.');
  }
  const a = Buffer.from(hash(code, user._id));
  const b = Buffer.from(rec.codeHash);
  if (code.length !== 6 || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    await Otp.updateOne({ _id: rec._id }, { $inc: { attempts: 1 } });
    throw new ApiError(400, 'That code is not correct.');
  }
  await Otp.deleteOne({ _id: rec._id });
}

module.exports = { issueCode, checkCode };
