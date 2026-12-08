'use strict';

const dns = require('dns');
const mongoose = require('mongoose');
const { mongoUri, isProd } = require('./env');

mongoose.set('strictQuery', true);

// mongodb+srv:// needs a DNS SRV lookup. Some router / ISP DNS servers refuse or time out on it
// (EREFUSED, ESERVFAIL, ETIMEOUT), so Node uses public DNS for it instead.
// Change the list with MONGO_DNS_SERVERS=8.8.8.8,1.1.1.1 in server/.env, or set it empty to use your system DNS.
const dnsServers = String(process.env.MONGO_DNS_SERVERS ?? '8.8.8.8,1.1.1.1')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
if (dnsServers.length > 0 && /^mongodb\+srv:/i.test(String(mongoUri))) {
  try {
    dns.setServers(dnsServers);
    console.log(`[db] using DNS servers ${dnsServers.join(', ')} for the Atlas lookup`);
  } catch (err) {
    console.warn('[db] could not set DNS servers:', err.message);
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const isDnsError = (err) => /querySrv|queryTxt|ENOTFOUND|EREFUSED|ESERVFAIL|ETIMEOUT/i.test(String(err && err.message));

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

let listenersAttached = false;
let connecting = null;

async function connectDB() {
  if (!listenersAttached) mongoose.connection.on('connected', () => console.log('[db] MongoDB connected'));
  if (!listenersAttached) mongoose.connection.on('error', (err) => console.error('[db] MongoDB error:', err.message));
  if (!listenersAttached) mongoose.connection.on('disconnected', () => console.warn('[db] MongoDB disconnected'));
  listenersAttached = true;

  // A DNS hiccup is often temporary, so try a few times before giving up.
  const ATTEMPTS = 3;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    try {
      await mongoose.connect(mongoUri, {
        autoIndex: !isProd, // build indexes automatically in dev; manage them explicitly in prod
        serverSelectionTimeoutMS: 15000,
      });
      break;
    } catch (err) {
      if (isDnsError(err) && attempt < ATTEMPTS) {
        console.warn(`[db] DNS lookup failed (${err.message}). Retrying ${attempt}/${ATTEMPTS - 1}...`);
        await sleep(2000);
        continue;
      }
      explainConnectionError(err);
      throw err;
    }
  }

  return mongoose.connection;
}

/**
 * Serverless-friendly connect (Vercel etc. never run server.js). Connects once per container and
 * reuses the connection; concurrent requests share the same in-flight attempt.
 */
function ensureDB() {
  if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose.connection);
  if (!connecting) {
    connecting = connectDB().finally(() => {
      connecting = null;
    });
  }
  return connecting;
}

async function disconnectDB() {
  await mongoose.connection.close();
}

module.exports = { connectDB, ensureDB, disconnectDB };
