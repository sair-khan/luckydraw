'use strict';

const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { signToken } = require('../middleware/auth');
const { normalizeNumber } = require('../services/whatsappService');
const otp = require('../services/otpService');
const { placeholderEmail, isPlaceholderEmail } = require('../utils/contact');

const SIGNUP_METHODS = ['email', 'whatsapp', 'sms'];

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
  const { name, password } = req.body;
  const method = String(req.body.method || '');
  if (!SIGNUP_METHODS.includes(method)) {
    throw new ApiError(400, 'Choose how you want to sign up: email, WhatsApp or phone number');
  }

  // Email sign-ups use the email; WhatsApp / phone sign-ups use the number.
  let mail;
  let number = null;
  if (method === 'email') {
    mail = String(req.body.email || '').trim().toLowerCase();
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
      pendingVerification: true,
    });
  }

  const { sent: sentVia, problems } = await otp.issueCode(user);
  res.status(201).json({ needsVerification: true, email: user.email, method, target: maskTarget(user), sentVia, problems });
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
  const ok = user && (await user.comparePassword(password));
  if (!ok) throw new ApiError(401, 'Invalid email/mobile number or password');
  if (user.isActive === false) {
    throw new ApiError(403, 'This account has been suspended. Please contact support.');
  }
  if (user.pendingVerification) {
    throw new ApiError(403, 'Please verify your account to finish creating it.', {
      code: 'NOT_VERIFIED',
      identifier: user.email,
    });
  }

  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });

  res.json({ token: signToken(user), user: userView(user) });
});

exports.me = asyncHandler(async (req, res) => {
  res.json({ user: userView(req.user) });
});
