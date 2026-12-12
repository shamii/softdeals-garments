const crypto = require('crypto');
const mongoose = require('mongoose');
const Shop = require('../models/Shop');
const User = require('../models/User');
const Setting = require('../models/Setting');
const { Counter, initCounters, counterId } = require('../models/Counter');
const ApiError = require('../utils/ApiError');
const { runAsShop, runUnscoped } = require('../utils/tenant');
const { env } = require('../config/env');

const { PLANS } = Shop;

/**
 * Create a subscriber shop with its admin user, settings and counters.
 * `activeMonths` > 0 activates it straight away (seed scripts, migrations);
 * otherwise it stays 'pending' until the first payment.
 * `starterProducts` adds the 50-item starter catalogue (new sign-ups).
 */
async function createShop({ shopName, ownerName, email, phone, city, password, plan = 'monthly', activeMonths = 0, isDemo = false, slug, starterProducts = false }) {
  email = String(email).trim().toLowerCase();
  if (await User.exists({ email })) throw ApiError.conflict('An account with this email already exists. Sign in instead.');

  const shop = new Shop({ name: shopName, ownerName, email, phone, city, plan, isDemo, slug });
  if (activeMonths > 0) {
    const end = new Date();
    end.setMonth(end.getMonth() + activeMonths);
    shop.currentPeriodEnd = end;
    shop.payments.push({ plan, amount: 0, orderId: `manual_${Date.now()}`, mode: 'manual', status: 'paid', periodStart: new Date(), periodEnd: end, paidAt: new Date() });
  }
  await shop.save();

  let user;
  try {
    user = await User.create({ name: ownerName || shopName, email, password, role: 'admin', shop: shop._id });
    await runAsShop(shop._id, async () => {
      await Setting.findOneAndUpdate(
        { key: 'shop' },
        { $set: { shopName, ...(phone && { phone }), email, ...(city && { address: city }) } },
        { upsert: true, setDefaultsOnInsert: true }
      );
    });
    await initCounters(shop._id);
  } catch (err) {
    // Do not leave a shop without an owner behind.
    await Shop.deleteOne({ _id: shop._id });
    if (user) await User.deleteOne({ _id: user._id });
    if (err?.code === 11000) throw ApiError.conflict('An account with this email already exists. Sign in instead.');
    throw err;
  }

  // New subscribers start with a ready catalogue. Not fatal: the shop works without it.
  if (starterProducts) {
    try {
      const { addStarterProducts } = require('./starterCatalog');
      await runAsShop(shop._id, () => addStarterProducts(user));
    } catch (err) {
      console.error(`[signup] starter products failed for shop ${shop._id}:`, err.message);
    }
  }
  return { shop, user };
}

/** Public summary of a shop's subscription, sent with /auth/me and /billing/status. */
const shopSummary = (shop) =>
  shop && {
    _id: shop._id,
    name: shop.name,
    plan: shop.plan,
    planName: PLANS[shop.plan]?.name,
    status: shop.status,
    daysLeft: shop.daysLeft,
    currentPeriodEnd: shop.currentPeriodEnd,
    graceUntil: shop.status === 'grace' ? shop.graceUntil : null,
    accessUntil: shop.accessUntil,
    isDemo: shop.isDemo,
  };

// ---------- Demo shop (quick demo login) ----------

const DEMO_USERS = {
  admin: { name: 'Demo Admin', email: 'demo.admin@softdeals.app' },
  staff: { name: 'Demo Staff', email: 'demo.staff@softdeals.app' },
};

let demoReady;

/**
 * The shared demo shop: its own data, separate from every real shop. Created
 * with sample products, customers and sales the first time someone uses it.
 * Demo users have random passwords: they sign in only through /auth/demo.
 */
const DEMO_SEED_BUDGET_MS = 12000;

function ensureDemoShop() {
  if (!demoReady) {
    demoReady = (async () => {
      let shop = await Shop.findOne({ slug: 'demo' });
      if (!shop) {
        const pw = crypto.randomBytes(24).toString('hex');
        try {
          ({ shop } = await createShop({ shopName: 'Soft Deals Demo Store', ownerName: DEMO_USERS.admin.name, email: DEMO_USERS.admin.email, password: pw, plan: 'yearly', activeMonths: 1200, isDemo: true, slug: 'demo', city: 'Bengaluru' }));
        } catch (err) {
          shop = await Shop.findOne({ slug: 'demo' }); // another instance created it first
          if (!shop) throw err;
        }
      }
      if (!(await User.exists({ email: DEMO_USERS.staff.email }))) {
        await User.create({ ...DEMO_USERS.staff, password: crypto.randomBytes(24).toString('hex'), role: 'staff', shop: shop._id }).catch((e) => {
          if (e?.code !== 11000) throw e;
        });
      }
      if (!shop.demoSeeded) {
        // Serverless functions are cut off after 30 s and a full seed takes longer on a
        // cloud database, so each login seeds for a while and the next one carries on.
        const done = await runAsShop(shop._id, async () => {
          const { seedDemo } = require('../scripts/seedData');
          const admin = await User.findOne({ email: DEMO_USERS.admin.email });
          return seedDemo(admin, () => {}, { resume: true, deadline: Date.now() + DEMO_SEED_BUDGET_MS });
        });
        if (done) await Shop.updateOne({ _id: shop._id }, { $set: { demoSeeded: true } });
      }
      return shop;
    })().finally(() => {
      demoReady = undefined; // shares one run between concurrent requests; later calls re-check (cheap)
    });
  }
  return demoReady;
}

// ---------- Startup: move a single-shop database to multi-tenant ----------

const LEGACY_UNIQUE_INDEXES = { products: 'code_1', customers: 'mobile_1', sales: 'invoiceNo_1', settings: 'key_1' };
const TENANT_COLLECTIONS = ['products', 'customers', 'sales', 'settings', 'stockmovements', 'offercampaigns'];

async function dropLegacyIndexes(db) {
  for (const [coll, name] of Object.entries(LEGACY_UNIQUE_INDEXES)) {
    try {
      const indexes = await db.collection(coll).indexes();
      if (indexes.some((i) => i.name === name)) {
        await db.collection(coll).dropIndex(name);
        console.log(`[tenancy] dropped old unique index ${coll}.${name}`);
      }
    } catch (err) {
      if (err?.codeName !== 'NamespaceNotFound') throw err;
    }
  }
}

/**
 * Idempotent, run on every startup:
 *  - data and users from before multi-tenancy (no `shop`) move into one
 *    "default" shop with an active plan, so the existing shop keeps working;
 *  - old global unique indexes and counters become per shop;
 *  - the platform owner account is created from PLATFORM_ADMIN_* if missing.
 */
async function ensureTenancy() {
  return runUnscoped(async () => {
    const db = mongoose.connection.db;
    await dropLegacyIndexes(db);

    const orphanUsers = await User.exists({ shop: { $exists: false }, role: { $ne: 'superadmin' } });
    let orphanData = false;
    for (const c of TENANT_COLLECTIONS) {
      if (await db.collection(c).findOne({ shop: { $exists: false } }, { projection: { _id: 1 } })) {
        orphanData = true;
        break;
      }
    }
    const legacyCounters = await Counter.find({ _id: { $not: /:/ } }).lean();

    let shop = await Shop.findOne({ slug: 'default' });
    if (!shop && (orphanUsers || orphanData)) {
      const setting = await db.collection('settings').findOne({ shop: { $exists: false } });
      const owner = await User.findOne({ shop: { $exists: false }, role: 'admin' }).sort({ createdAt: 1 });
      const end = new Date();
      end.setFullYear(end.getFullYear() + 1);
      shop = await Shop.create({
        name: setting?.shopName || 'My Garment Shop',
        ownerName: owner?.name,
        email: owner?.email || setting?.email,
        phone: setting?.phone,
        plan: 'yearly',
        slug: 'default',
        currentPeriodEnd: end,
        payments: [{ plan: 'yearly', amount: 0, orderId: 'migration', mode: 'manual', status: 'paid', periodStart: new Date(), periodEnd: end, paidAt: new Date() }],
      });
      console.log(`[tenancy] existing data moved to shop "${shop.name}" (${shop._id}), active until ${end.toDateString()}`);
    }

    if (shop) {
      for (const c of TENANT_COLLECTIONS) await db.collection(c).updateMany({ shop: { $exists: false } }, { $set: { shop: shop._id } });
      await User.updateMany({ shop: { $exists: false }, role: { $ne: 'superadmin' } }, { $set: { shop: shop._id } });
      for (const c of legacyCounters) {
        await Counter.updateOne({ _id: counterId(shop._id, c._id) }, { $max: { seq: c.seq } }, { upsert: true });
        await Counter.deleteOne({ _id: c._id });
      }
    } else if (legacyCounters.length) {
      await Counter.deleteMany({ _id: { $in: legacyCounters.map((c) => c._id) } }); // nothing to keep them for
    }

    const { email, password, name } = env.platformAdmin;
    if (email && password && !(await User.exists({ email }))) {
      await User.create({ name, email, password, role: 'superadmin' });
      console.log(`[tenancy] platform owner account created: ${email}`);
    }
  });
}

module.exports = { createShop, shopSummary, ensureDemoShop, ensureTenancy, DEMO_USERS, PLANS };
