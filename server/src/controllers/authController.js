'use strict';

const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { signToken } = require('../middleware/auth');

const userView = (u) => ({ id: String(u._id), name: u.name, email: u.email, role: u.role });

exports.register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  const existing = await User.findOne({ email: String(email).toLowerCase() });
  if (existing) throw new ApiError(409, 'An account with this email already exists');

  // Role is never taken from the request: public sign-ups are always regular users.
  const user = await User.create({ name, email, password, role: 'user' });
  res.status(201).json({ token: signToken(user), user: userView(user) });
});

exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email: String(email).toLowerCase() }).select('+password');
  const ok = user && (await user.comparePassword(password));
  if (!ok) throw new ApiError(401, 'Invalid email or password');
  if (user.isActive === false) {
    throw new ApiError(403, 'This account has been suspended. Please contact support.');
  }

  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });

  res.json({ token: signToken(user), user: userView(user) });
});

exports.me = asyncHandler(async (req, res) => {
  res.json({ user: userView(req.user) });
});
