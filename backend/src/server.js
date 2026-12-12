const { env, assertEnv } = require('./config/env');
const { connectDB } = require('./config/db');
const { ensureTenancy } = require('./services/shopService');
const { createApp } = require('./app');

async function start() {
  assertEnv();
  await connectDB(env.mongoUri);
  await ensureTenancy();

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[api] listening on http://localhost:${env.port}/api (${env.nodeEnv}, TZ=${env.timezone})`);
  });

  const shutdown = (signal) => {
    console.log(`[api] ${signal} received, shutting down`);
    server.close(() => require('mongoose').connection.close(false).then(() => process.exit(0)));
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  return server;
}

if (require.main === module) {
  start().catch((err) => {
    console.error('[api] failed to start:', err.message);
    process.exit(1);
  });
}

module.exports = { start };
