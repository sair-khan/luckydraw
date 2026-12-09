'use strict';

const config = require('../config/env');

/**
 * Decide whether a browser origin may call this API.
 * Allowed: every address listed in CLIENT_URL, local development, and any *.vercel.app site
 * (so a Vercel-hosted client works even before CLIENT_URL is set).
 * The API uses Bearer tokens, not cookies, so this does not expose user sessions.
 */
function isAllowedOrigin(origin) {
  if (!origin) return true; // curl, server-to-server, same-origin
  const clean = origin.replace(/\/+$/, '');
  if (config.clientUrls.includes(clean)) return true;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(clean)) return true;
  if (/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.vercel\.app$/i.test(clean)) return true;
  return false;
}

function corsOrigin(origin, callback) {
  callback(null, isAllowedOrigin(origin));
}

module.exports = { isAllowedOrigin, corsOrigin };
