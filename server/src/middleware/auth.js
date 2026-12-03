'use strict';

const jwt = require('jsonwebtoken');
const config = require('../config/env');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

function signToken(user) {
  return jwt.sign({ sub: String(user._id), role: user.role }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
}

/** Returns the User for a JWT, or null if the token is missing/invalid/expired. */
async function userFromToken(token) {
  if (!token) return null;
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    return null;
  }
  const user = await User.findById(payload.sub);
  // Suspended accounts are rejected everywhere (REST + sockets) even with a still-valid token.
  if (!user || user.isActive === false) return null;
  return user;
}

function extractToken(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7) : null;
}

/** Requires a valid JWT. Sets req.user. */
const authenticate = asyncHandler(async (req, _res, next) => {
  const token = extractToken(req);
  if (!token) throw new ApiError(401, 'Authentication required');
  const user = await userFromToken(token);
  if (!user) throw new ApiError(401, 'Invalid or expired token');
  req.user = user;
  next();
});

/** Sets req.user when a valid token is present, otherwise continues anonymously. */
const optionalAuth = asyncHandler(async (req, _res, next) => {
  const token = extractToken(req);
  if (token) {
    const user = await userFromToken(token);
    if (user) req.user = user;
  }
  next();
});

const requireAdmin = (req, _res, next) => {
  if (req.user && req.user.role === 'admin') return next();
  return next(new ApiError(403, 'Admin access required'));
};

module.exports = { signToken, userFromToken, authenticate, optionalAuth, requireAdmin };
