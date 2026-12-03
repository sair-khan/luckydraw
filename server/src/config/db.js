'use strict';

const mongoose = require('mongoose');
const { mongoUri, isProd } = require('./env');

mongoose.set('strictQuery', true);

function explainConnectionError(err) {
  const msg = String(err && err.message);
  const hints = [];
  if (/ssl|tls|alert number 80|ReplicaSetNoPrimary|Server selection timed out/i.test(msg)) {
    hints.push(
      'Atlas is refusing the connection. Most common cause: your current IP is not in Atlas -> Network Access (add your IP or 0.0.0.0/0, wait ~1 min).',
      'Also check that the cluster is not paused, and try a different network (phone hotspot) if your ISP blocks it.'
    );
  }
  if (/bad auth|Authentication failed/i.test(msg)) {
    hints.push('Wrong database username/password in MONGO_URI (remove any < > brackets and URL-encode special characters).');
  }
  if (/ECONNREFUSED/i.test(msg)) {
    hints.push('Nothing is listening on that address. Start local MongoDB, or use your Atlas connection string.');
  }
  if (/querySrv|ENOTFOUND/i.test(msg)) {
    hints.push('DNS lookup for the mongodb+srv address failed. Check your internet/DNS, or try another network.');
  }
  hints.forEach((h) => console.error(`[db] hint: ${h}`));
}

async function connectDB() {
  mongoose.connection.on('connected', () => console.log('[db] MongoDB connected'));
  mongoose.connection.on('error', (err) => console.error('[db] MongoDB error:', err.message));
  mongoose.connection.on('disconnected', () => console.warn('[db] MongoDB disconnected'));

  try {
    await mongoose.connect(mongoUri, {
      autoIndex: !isProd, // build indexes automatically in dev; manage them explicitly in prod
      serverSelectionTimeoutMS: 15000,
    });
  } catch (err) {
    explainConnectionError(err);
    throw err;
  }

  return mongoose.connection;
}

async function disconnectDB() {
  await mongoose.connection.close();
}

module.exports = { connectDB, disconnectDB };
