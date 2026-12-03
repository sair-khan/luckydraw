'use strict';

/**
 * Usage:
 *   npm run seed                  -> creates the admin account from .env
 *   npm run seed:demo             -> admin + 8 demo users + an active demo campaign with tickets
 *   npm run seed:demo -- --ends-in=2   -> demo campaign closes in 2 minutes (default 120)
 */

const crypto = require('crypto');
const config = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const Campaign = require('../models/Campaign');
const Ticket = require('../models/Ticket');
const { newOrderId } = require('../utils/format');

const args = process.argv.slice(2);
const wantsDemo = args.includes('--demo');
const endsInArg = args.find((a) => a.startsWith('--ends-in='));
const endsInMinutes = endsInArg ? Number(endsInArg.split('=')[1]) : 120;

async function ensureAdmin() {
  const email = (config.adminEmail || 'admin@luckdraw.local').toLowerCase();
  const password = config.adminPassword || 'ChangeMe123!';
  let admin = await User.findOne({ email });
  if (admin) {
    console.log(`[seed] admin already exists: ${email}`);
    return admin;
  }
  admin = await User.create({ name: 'LuckDraw Admin', email, password, role: 'admin' });
  console.log(`[seed] admin created: ${email} / ${password}`);
  return admin;
}

async function seedDemo(admin) {
  const users = [];
  for (let i = 1; i <= 8; i += 1) {
    const email = `demo${i}@luckdraw.local`;
    let user = await User.findOne({ email });
    if (!user) {
      user = await User.create({ name: `Demo Player ${i}`, email, password: 'Demo12345!', role: 'user' });
    }
    users.push(user);
  }
  console.log('[seed] demo users: demo1..demo8@luckdraw.local / Demo12345!');

  const campaign = await Campaign.create({
    title: `Demo Mega Draw ${new Date().toISOString().slice(11, 16)}`,
    description: 'Demo campaign created by the seed script. Win a car, smartphones and smartwatches!',
    ticketPrice: 10,
    maxTickets: 200,
    maxTicketsPerUser: 50,
    endsAt: new Date(Date.now() + endsInMinutes * 60 * 1000),
    status: 'active',
    createdBy: admin._id,
    prizes: [
      { tier: 1, name: 'Grand Prize - Sedan Car', quantity: 1, costPerUnit: 900 },
      { tier: 2, name: 'Smartphone', quantity: 3, costPerUnit: 150 },
      { tier: 3, name: 'Smartwatch', quantity: 5, costPerUnit: 40 },
    ],
  });

  for (const user of users) {
    const quantity = 3 + Math.floor(Math.random() * 10);
    const reservation = await Campaign.reserveTickets(campaign._id, quantity);
    if (!reservation) continue;
    const orderId = newOrderId(crypto);
    const docs = [];
    for (let n = reservation.firstNumber; n <= reservation.lastNumber; n += 1) {
      docs.push({
        campaign: campaign._id,
        user: user._id,
        number: n,
        code: Ticket.formatCode(n),
        orderId,
        pricePaid: campaign.ticketPrice,
      });
    }
    await Ticket.insertMany(docs);
  }

  console.log(`[seed] demo campaign "${campaign.title}" is ACTIVE and closes in ${endsInMinutes} minute(s).`);
  console.log(`[seed] id: ${campaign._id}`);
}

(async () => {
  try {
    await connectDB();
    const admin = await ensureAdmin();
    if (wantsDemo) await seedDemo(admin);
  } catch (err) {
    console.error('[seed] failed:', err.message);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
})();
