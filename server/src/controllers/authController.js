'use strict';

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { signToken } = require('../middleware/auth');
const { normalizeNumber } = require('../services/whatsappService');
const otp = require('../services/otpService');
const { placeholderEmail, isPlaceholderEmail } = require('../utils/contact');
const { assertDeliverableEmail } = require('../utils/emailCheck');

// New accounts are created with an email address only; the email is confirmed with a one-time code.
const SIGNUP_METHODS = ['email'];

const MAX_FAILED_LOGINS = 5;
const LOCK_MS = 15 * 60 * 1000;
let dummyHash = null; // used so a wrong email takes as long as a wrong password (no account probing by timing)

const userView = (u) => ({
  id: String(u._id),
  name: u.name,
  email: isPlaceholderEmail(u.email) ? '' : u.email,
  role: u.role,
  signupMethod: u.signupMethod || '',
  whatsapp: u.whatsapp || '',
  whatsappVerified: !!u.whatsappVerified,
});

const maskNumber = (n = '') => (n.length <= 6 ? n : `${n.slice(0, 3)}${'*'.repeat(n.length - 6)}${n.slice(-3)}`);

function maskEmail(e = '') {
  const [local = '', domain = ''] = e.split('@');
  return `${local.slice(0, 2)}${'*'.repeat(Math.max(1, local.length - 2))}@${domain}`;
}

/** Where the code was sent, hidden in part: shown to the person on the verify screen. */
const maskTarget = (u) => (u.signupMethod === 'email' ? maskEmail(u.email) : maskNumber(u.whatsapp || ''));

/** Lowercase plus Gmail dot / +tag variants, so accounts made before normalisation still match. */
function emailCandidates(raw) {
  const e = String(raw || '').trim().toLowerCase();
  const set = new Set([e]);
  const [local, domain] = e.split('@');
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    const base = local.split('+')[0].replace(/\./g, '');
    set.add(`${base}@gmail.com`);
  }
  return [...set];
}

exports.register = asyncHandler(async (req, res) => {
  // Once Google sign-in is set up, accounts can only be created with a Google-verified email.
  if (process.env.GOOGLE_CLIENT_ID) {
    throw new ApiError(403, 'Please sign up with your Google account.');
  }
  const { name, password } = req.body;
  const method = String(req.body.method || '');
  if (!SIGNUP_METHODS.includes(method)) {
    throw new ApiError(400, 'Sign up is available with an email address only');
  }

  // Email sign-ups use the email; WhatsApp / phone sign-ups use the number.
  let mail;
  let number = null;
  if (method === 'email') {
    mail = String(req.body.email || '').trim().toLowerCase();
    // Only real, reachable email addresses can create an account.
    await assertDeliverableEmail(mail);
  } else {
    number = normalizeNumber(req.body.number);
    if (!number) {
      throw new ApiError(400, 'Please enter a valid mobile number with the country code, for example +923001234567');
    }
    const numberOwner = await User.findOne({ whatsapp: number, whatsappVerified: true });
    if (numberOwner) throw new ApiError(409, 'An account with this number already exists');
    mail = placeholderEmail(number);
  }

  let user = await User.findOne({ email: mail }).select('+password');
  if (user && !user.pendingVerification) {
    throw new ApiError(409, method === 'email' ? 'An account with this email already exists' : 'An account with this number already exists');
  }

  if (user) {
    // Unfinished sign-up with the same email or number: let the person start over with their new details.
    user.name = name;
    user.password = password;
    user.signupMethod = method;
    if (number) user.whatsapp = number;
    user.pendingVerification = false; // no email code step any more: the account is ready at once
    await user.save();
  } else {
    // Role is never taken from the request: public sign-ups are always regular users.
    user = await User.create({
      name,
      email: mail,
      password,
      signupMethod: method,
      ...(number ? { whatsapp: number } : {}),
      role: 'user',
      whatsappVerified: false,
      pendingVerification: false, // no email code step: the account is ready at once
    });
  }

  // Signed in straight away, the same response shape as login.
  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });
  res.status(201).json({ token: signToken(user), user: userView(user) });
});

async function pendingUser(email) {
  const user = await User.findOne({ email: String(email).toLowerCase() });
  if (!user || !user.pendingVerification) {
    throw new ApiError(400, 'There is no sign-up waiting for verification for this email.');
  }
  return user;
}

exports.verifyOtp = asyncHandler(async (req, res) => {
  const user = await pendingUser(req.body.email);
  await otp.checkCode(user, req.body.code);

  user.pendingVerification = false;
  // The number counts as verified only when the code went to a number (not for email sign-ups).
  if (user.whatsapp && user.signupMethod !== 'email') user.whatsappVerified = true;
  try {
    await user.save();
  } catch (err) {
    if (err && err.code === 11000) throw new ApiError(409, 'This WhatsApp number was verified by another account.');
    throw err;
  }
  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });
  res.json({ token: signToken(user), user: userView(user) });
});

exports.resendOtp = asyncHandler(async (req, res) => {
  const user = await pendingUser(req.body.email);
  const { sent: sentVia, problems } = await otp.issueCode(user);
  res.json({ ok: true, method: user.signupMethod || 'whatsapp', target: maskTarget(user), sentVia, problems });
});

exports.login = asyncHandler(async (req, res) => {
  const identifier = String(req.body.identifier || req.body.email || '').trim();
  const { password } = req.body;

  let query;
  if (identifier.includes('@')) {
    query = { email: { $in: emailCandidates(identifier) } };
  } else {
    const number = normalizeNumber(identifier);
    query = number ? { whatsapp: number, whatsappVerified: true } : null;
  }

  const user = query ? await User.findOne(query).select('+password') : null;

  if (user && user.lockUntil && user.lockUntil > new Date()) {
    const mins = Math.ceil((user.lockUntil - new Date()) / 60000);
    throw new ApiError(429, `Too many failed attempts. Please try again in ${mins} minute${mins === 1 ? '' : 's'}.`);
  }

  let ok = false;
  if (user) {
    ok = await user.comparePassword(password);
  } else {
    dummyHash = dummyHash || bcrypt.hashSync('not-a-real-password', 12);
    await bcrypt.compare(String(password || ''), dummyHash);
  }
  if (!ok) {
    if (user) {
      const fails = (user.loginAttempts || 0) + 1;
      const set = fails >= MAX_FAILED_LOGINS ? { loginAttempts: 0, lockUntil: new Date(Date.now() + LOCK_MS) } : { loginAttempts: fails };
      await User.updateOne({ _id: user._id }, { $set: set });
    }
    throw new ApiError(401, 'Invalid email/mobile number or password. Please create an account.');
  }
  if (user.isActive === false) {
    throw new ApiError(403, 'This account has been suspended. Please contact support.');
  }
  // Sign-ups left waiting for a code before the code step was removed: the right password is enough now.
  if (user.pendingVerification) {
    await User.updateOne({ _id: user._id }, { $set: { pendingVerification: false } });
    user.pendingVerification = false;
  }

  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date(), loginAttempts: 0, lockUntil: null } });

  res.json({ token: signToken(user), user: userView(user) });
});

/**
 * POST /api/auth/google  { credential }
 * Signs up or logs in with a Google account. Google itself confirms the email address belongs to the
 * person, so only real, Google-verified emails can get in.
 */
exports.google = asyncHandler(async (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new ApiError(503, 'Google sign-in is not set up on this server yet.');

  const credential = String(req.body.credential || '');
  if (!credential) throw new ApiError(400, 'Missing Google sign-in token');

  let info;
  try {
    const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw new Error('rejected');
    info = await r.json();
  } catch {
    throw new ApiError(401, 'Google could not confirm this sign-in. Please try again.');
  }

  const issuerOk = info.iss === 'accounts.google.com' || info.iss === 'https://accounts.google.com';
  const verified = info.email_verified === true || info.email_verified === 'true';
  if (info.aud !== clientId || !issuerOk || !verified || !info.email) {
    throw new ApiError(401, 'This Google account could not be verified.');
  }

  const email = String(info.email).trim().toLowerCase();
  let user = await User.findOne({ email: { $in: emailCandidates(email) } });

  if (user) {
    if (user.isActive === false) {
      throw new ApiError(403, 'This account has been suspended. Please contact support.');
    }
    // Google has now confirmed this email, so an unfinished sign-up is complete.
    if (user.pendingVerification) {
      user.pendingVerification = false;
      await user.save();
    }
  } else {
    user = await User.create({
      name: String(info.name || email.split('@')[0]).trim().slice(0, 80).padEnd(2, ' '),
      email,
      // No password is used for Google accounts; this is a random value nobody knows.
      password: crypto.randomBytes(32).toString('hex'),
      signupMethod: 'email',
      role: 'user',
      pendingVerification: false,
    });
  }

  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date(), loginAttempts: 0, lockUntil: null } });
  res.json({ token: signToken(user), user: userView(user) });
});

exports.me = asyncHandler(async (req, res) => {
  res.json({ user: userView(req.user) });
});
