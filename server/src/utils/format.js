'use strict';

/** "Sair Khan" -> "Sa*** K."  (winners are shown publicly, so names are masked) */
function maskName(name) {
  const parts = String(name || 'Player').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Player';
  const first = parts[0];
  const head = `${first.slice(0, Math.min(2, first.length))}***`;
  if (parts.length === 1) return head;
  const lastInitial = parts[parts.length - 1].charAt(0).toUpperCase();
  return `${head} ${lastInitial}.`;
}

function newOrderId(crypto) {
  return `ORD-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

module.exports = { maskName, newOrderId };
