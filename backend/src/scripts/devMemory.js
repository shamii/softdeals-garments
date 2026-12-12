/**
 * Run the API with no MongoDB installed: starts an in-memory replica set
 * (transactions supported), seeds an admin + demo data, then starts the server.
 * Data is lost when the process stops. For trying the app out only.
 *
 *   npm run dev:memory
 */
const { MongoMemoryReplSet } = require('mongodb-memory-server');

(async () => {
  console.log('[memory] starting in-memory MongoDB replica set (first run downloads mongod, ~100MB)...');
  const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  process.env.MONGODB_URI = replSet.getUri('garment_shop');
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'dev-memory-secret-not-for-production-use-only';

  const { start } = require('../server');
  await start();

  const { ensureAdmin, seedDemo } = require('./seedData');
  const email = process.env.ADMIN_EMAIL || 'admin@shop.com';
  const password = process.env.ADMIN_PASSWORD || 'Admin@123';
  const { user } = await ensureAdmin({ name: process.env.ADMIN_NAME || 'Shop Admin', email, password, shopName: 'Soft Deals Garments' });
  await require('../utils/tenant').runAsShop(user.shop, () => seedDemo(user));
  console.log(`[memory] ready. Log in with ${email} / ${password}`);

  const stop = async () => {
    await replSet.stop();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
})().catch((err) => {
  console.error('[memory] failed:', err);
  process.exit(1);
});
