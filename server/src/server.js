'use strict';

const http = require('http');
const config = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const app = require('./app');
const { initSockets } = require('./sockets');
const scheduler = require('./services/scheduler');
const drawService = require('./services/drawService');

async function main() {
  await connectDB();

  const server = http.createServer(app);
  initSockets(server);

  await drawService.recoverStuckDraws();
  scheduler.start();

  server.listen(config.port, () => {
    console.log(`[server] LuckDraw API listening on http://localhost:${config.port} (${config.nodeEnv})`);
  });

  const shutdown = async (signal) => {
    console.log(`[server] ${signal} received, shutting down`);
    scheduler.stop();
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('[server] failed to start:', err.message);
  process.exit(1);
});
