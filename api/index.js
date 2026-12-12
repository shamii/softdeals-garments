/**
 * Vercel serverless entry: runs the Express API from backend/ as one function.
 * vercel.json rewrites every /api/* request here; req.url keeps the original
 * path, so the Express routes match as they do locally.
 *
 * Local development does not use this file (backend/src/server.js does).
 */
const { env, assertEnv } = require('../backend/src/config/env');
const { connectDB } = require('../backend/src/config/db');
const { ensureTenancy } = require('../backend/src/services/shopService');
const { createApp } = require('../backend/src/app');

const app = createApp();

// Connect once per function instance; warm invocations reuse the connection.
let ready;
function init() {
  if (!ready) {
    ready = (async () => {
      assertEnv();
      await connectDB(env.mongoUri);
      await ensureTenancy();
    })().catch((err) => {
      ready = undefined; // retry on the next request
      throw err;
    });
  }
  return ready;
}

module.exports = async (req, res) => {
  try {
    await init();
  } catch (err) {
    console.error('[api] startup failed:', err.message);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ success: false, message: 'Service is starting or the database is unreachable. Try again shortly.' }));
  }
  return app(req, res);
};
