'use strict';

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const config = require('./config/env');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { ensureDB } = require('./config/db');

const app = express();

app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: require('./utils/corsOrigin').corsOrigin, credentials: true }));
app.use(express.json({ limit: '100kb' }));
if (config.nodeEnv !== 'test') app.use(morgan(config.isProd ? 'combined' : 'dev'));

// Friendly landing response so opening the API address in a browser is not a 404.
app.get('/', (_req, res) =>
  res.json({
    name: 'LuckDraw API',
    status: 'running',
    health: '/api/health',
    note: 'All endpoints live under /api (for example /api/campaigns).',
  })
);

app.get('/api/health', (_req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

// Basic abuse protection
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, standardHeaders: true, legacyHeaders: false }));
app.use(
  '/api/auth',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Too many attempts, please try again later' },
  })
);

// Serverless hosts never run server.js, so make sure MongoDB is connected before any API route.
// Locally the connection already exists, so this returns immediately.
app.use('/api', async (_req, _res, next) => {
  try {
    await ensureDB();
    next();
  } catch (err) {
    next(err);
  }
});

app.use('/api', routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
