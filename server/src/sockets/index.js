'use strict';

/**
 * Socket.io layer.
 *
 * Public rooms   campaign:<id>  -> `tickets_update`, `campaign_status` (anyone may subscribe)
 * Gated rooms    draw:<id>      -> draw_started | draw_countdown | draw_slot_start | draw_tick |
 *                                  draw_winner | draw_complete | draw_viewers
 *
 * A socket can only join a draw room through `join_draw`, which runs the SAME ticket-holder
 * gatekeeper as the REST API. Unauthenticated sockets and non-holders are rejected.
 */

const { Server } = require('socket.io');
const config = require('../config/env');
const { setIO } = require('./io');
const { userFromToken } = require('../middleware/auth');
const { getDrawAccess } = require('../middleware/liveAccess');
const drawService = require('../services/drawService');

function initSockets(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: require('../utils/corsOrigin').corsOrigin, credentials: true },
  });
  setIO(io);

  // Optional authentication: the handshake token is verified, but anonymous sockets may still
  // subscribe to public campaign rooms.
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth && socket.handshake.auth.token;
      socket.user = token ? await userFromToken(token) : null;
    } catch {
      socket.user = null;
    }
    next();
  });

  const broadcastViewers = (drawId) => {
    const room = `draw:${drawId}`;
    const viewers = io.sockets.adapter.rooms.get(room)?.size || 0;
    io.to(room).emit('draw_viewers', { drawId, viewers });
  };

  io.on('connection', (socket) => {
    socket.data.drawRooms = new Set();

    socket.on('subscribe_campaign', (campaignId) => {
      if (typeof campaignId === 'string' && campaignId.length <= 40) socket.join(`campaign:${campaignId}`);
    });

    socket.on('unsubscribe_campaign', (campaignId) => {
      if (typeof campaignId === 'string') socket.leave(`campaign:${campaignId}`);
    });

    socket.on('join_draw', async (drawId, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      try {
        const access = await getDrawAccess(socket.user && socket.user._id, drawId);
        if (!access.allowed) {
          return reply({ ok: false, error: access.code });
        }
        const room = `draw:${drawId}`;
        socket.join(room);
        socket.data.drawRooms.add(String(drawId));
        const snapshot = await drawService.getSnapshot(access.draw);
        reply({
          ok: true,
          snapshot,
          myTickets: access.tickets.map((t) => ({ number: t.number, code: t.code })),
          viewers: io.sockets.adapter.rooms.get(room)?.size || 1,
        });
        return broadcastViewers(String(drawId));
      } catch (err) {
        console.error('[socket] join_draw failed', err.message);
        return reply({ ok: false, error: 'SERVER_ERROR' });
      }
    });

    socket.on('leave_draw', (drawId) => {
      socket.leave(`draw:${drawId}`);
      socket.data.drawRooms.delete(String(drawId));
      broadcastViewers(String(drawId));
    });

    socket.on('disconnecting', () => {
      // Rooms are already left by the time 'disconnect' fires, so schedule updates now.
      const rooms = [...socket.data.drawRooms];
      setImmediate(() => rooms.forEach(broadcastViewers));
    });
  });

  return io;
}

module.exports = { initSockets };
