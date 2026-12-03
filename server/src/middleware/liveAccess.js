'use strict';

/**
 * Live Draw Access Gatekeeper.
 *
 * Only authenticated users holding at least one valid ticket for the draw's campaign may
 * enter the live room. The same check is used by the REST endpoint (/api/draws/:drawId/live)
 * and by the Socket.io `join_draw` handler, so there is no way around it.
 */

const mongoose = require('mongoose');
const Draw = require('../models/Draw');
const Ticket = require('../models/Ticket');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

/**
 * @returns {{allowed:boolean, code:string, draw?:object, tickets?:object[]}}
 * code: OK | AUTH_REQUIRED | NOT_FOUND | NO_TICKET
 */
async function getDrawAccess(userId, drawId) {
  if (!userId) return { allowed: false, code: 'AUTH_REQUIRED' };
  if (!mongoose.isValidObjectId(drawId)) return { allowed: false, code: 'NOT_FOUND' };

  const draw = await Draw.findById(drawId);
  if (!draw) return { allowed: false, code: 'NOT_FOUND' };

  const tickets = await Ticket.find({
    campaign: draw.campaign,
    user: userId,
    paymentStatus: { $ne: 'refunded' },
  })
    .sort({ number: 1 })
    .select('number code isWinner');

  if (tickets.length === 0) return { allowed: false, code: 'NO_TICKET', draw };
  return { allowed: true, code: 'OK', draw, tickets };
}

const requireTicketHolder = asyncHandler(async (req, _res, next) => {
  const access = await getDrawAccess(req.user && req.user._id, req.params.drawId);
  if (access.code === 'NOT_FOUND') throw new ApiError(404, 'Draw not found');
  if (access.code === 'AUTH_REQUIRED') throw new ApiError(401, 'Authentication required');
  if (!access.allowed) {
    throw new ApiError(403, 'Only ticket holders for this draw can enter the live room');
  }
  req.draw = access.draw;
  req.myTickets = access.tickets;
  next();
});

module.exports = { getDrawAccess, requireTicketHolder };
