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
    const env = process.env;
    const twilio = Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN);
    console.log(
      `[messages] email: ${env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS ? 'ready' : 'NOT set up'} | ` +
        `whatsapp: ${String(env.WHATSAPP_PROVIDER || 'off').toLowerCase() === 'twilio' && twilio && env.TWILIO_WHATSAPP_FROM ? 'ready' : 'NOT set up'} | ` +
        `sms: ${twilio && (env.TWILIO_SMS_FROM || env.TWILIO_MESSAGING_SERVICE_SID) ? 'ready' : 'NOT set up'}  (run: npm run test:message -- status)`
    );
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
