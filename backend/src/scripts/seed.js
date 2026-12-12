/**
 * Usage:
 *   npm run seed        -> create the first admin and their shop (from ADMIN_* env vars), active for 12 months
 *   npm run seed:demo   -> also add demo products, customers and a month of sales
 */
const mongoose = require('mongoose');
const { env, assertEnv } = require('../config/env');
const { connectDB } = require('../config/db');
const { ensureTenancy } = require('../services/shopService');
const { runAsShop } = require('../utils/tenant');
const { ensureAdmin, seedDemo } = require('./seedData');

(async () => {
  try {
    assertEnv();
    await connectDB(env.mongoUri);
    await ensureTenancy();

    const email = process.env.ADMIN_EMAIL || 'admin@shop.com';
    const password = process.env.ADMIN_PASSWORD || 'Admin@123';
    const { user, created } = await ensureAdmin({ name: process.env.ADMIN_NAME || 'Shop Admin', email, password, shopName: process.env.SHOP_NAME || 'Soft Deals Garments' });
    console.log(created ? `[seed] admin created: ${email}` : `[seed] admin already exists: ${email}`);

    if (process.argv.includes('--demo')) await runAsShop(user.shop, () => seedDemo(user));
    console.log('[seed] done');
  } catch (err) {
    console.error('[seed] failed:', err);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
})();
