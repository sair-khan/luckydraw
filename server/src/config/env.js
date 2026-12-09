'use strict';

require('dotenv').config();

const REQUIRED = ['MONGO_URI', 'JWT_SECRET'];

const missing = REQUIRED.filter((key) => !process.env[key]);
if (missing.length > 0) {
  throw new Error(
    `Missing required environment variables: ${missing.join(', ')}. ` +
      'Copy .env.example to .env and fill them in.'
  );
}

const isProd = process.env.NODE_ENV === 'production';

if (isProd && process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters in production.');
}

module.exports = Object.freeze({
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  port: Number(process.env.PORT) || 5000,
  clientUrl: String(process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim().replace(/\/+$/, ''),
  // CLIENT_URL may list several allowed origins, comma-separated, for example:
  //   http://localhost:5173,https://my-client.vercel.app
  clientUrls: String(process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean),
  mongoUri: process.env.MONGO_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  adminEmail: process.env.ADMIN_EMAIL,
  adminPassword: process.env.ADMIN_PASSWORD,

  // Fairness: when true, a local random value may replace drand/Bitcoin entropy if both are
  // unreachable. Never allowed in production unless explicitly enabled.
  allowLocalEntropy:
    process.env.ENTROPY_ALLOW_LOCAL !== undefined
      ? process.env.ENTROPY_ALLOW_LOCAL === 'true'
      : !isProd,

  // Draw animation speed multiplier: 1 = normal show, 0.2 = 5x faster (handy for demos/tests)
  drawSpeed: Number(process.env.DRAW_SPEED) > 0 ? Number(process.env.DRAW_SPEED) : 1,

  schedulerIntervalMs: Number(process.env.SCHEDULER_INTERVAL_MS) || 15000,
});
