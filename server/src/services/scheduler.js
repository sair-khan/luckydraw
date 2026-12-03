'use strict';

/**
 * Lightweight in-process scheduler (no extra infrastructure needed for the capstone):
 *  - closes sales automatically when a campaign's end time passes
 *  - retries the public-entropy fetch for campaigns whose sales are closed but not yet locked
 */

const Campaign = require('../models/Campaign');
const config = require('../config/env');
const drawService = require('./drawService');

let timer = null;
let running = false;

async function tick() {
  if (running) return;
  running = true;
  try {
    const due = await Campaign.find({ status: 'active', endsAt: { $lte: new Date() } }).select('_id title');
    const unlocked = await Campaign.find({
      status: 'sales_closed',
      'fairness.publicEntropy.value': { $exists: false },
    }).select('_id title');

    for (const c of [...due, ...unlocked]) {
      try {
        await drawService.lockSales(c._id);
        console.log(`[scheduler] sales closed and locked for "${c.title}"`);
      } catch (err) {
        if (err.status !== 409) console.error(`[scheduler] lockSales failed for "${c.title}":`, err.message);
      }
    }
  } catch (err) {
    console.error('[scheduler] tick failed', err.message);
  } finally {
    running = false;
  }
}

function start() {
  if (timer) return;
  timer = setInterval(tick, config.schedulerIntervalMs);
  timer.unref();
  tick();
}

function stop() {
  if (timer) clearInterval(timer);
  timer = null;
}

module.exports = { start, stop, tick };
