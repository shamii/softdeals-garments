const Shop = require('../models/Shop');
const User = require('../models/User');
const PlatformOffer = require('../models/PlatformOffer');
const ApiError = require('../utils/ApiError');

const { PLANS } = Shop;
const DAY = 86400000;
const KEEP_ACTIVITY = 50;

/*
 * Platform owner (superadmin). Sees subscribers, their plans and payments, and manages
 * access (grace days, extension, suspension) and offers. Never reads a shop's products,
 * bills, stock or reports: those belong to the shop.
 */

const latest = (...dates) => dates.filter(Boolean).reduce((a, b) => (a > b ? a : b), new Date());

function shopRow(shop, users) {
  const paid = shop.payments.filter((x) => x.status === 'paid');
  const money = paid.filter((x) => x.mode !== 'manual');
  const last = paid.at(-1);
  return {
    _id: shop._id,
    name: shop.name,
    ownerName: shop.ownerName,
    email: shop.email,
    phone: shop.phone,
    city: shop.city,
    plan: shop.plan,
    planName: PLANS[shop.plan]?.name,
    status: shop.status,
    daysLeft: shop.daysLeft,
    currentPeriodEnd: shop.currentPeriodEnd,
    graceUntil: shop.graceUntil,
    accessUntil: shop.accessUntil,
    suspendReason: shop.isActive ? undefined : shop.suspendReason,
    isDemo: shop.isDemo,
    createdAt: shop.createdAt,
    paidTotal: money.reduce((sum, x) => sum + x.amount, 0), // includes test-mode payments
    collected: money.filter((x) => x.mode === 'razorpay').reduce((sum, x) => sum + x.amount, 0),
    payments: paid.length,
    lastPayment: last ? { amount: last.amount, mode: last.mode, plan: last.plan, paidAt: last.paidAt } : null,
    users,
    activity: [...shop.activity].reverse().slice(0, 10),
  };
}

exports.shops = async (_req, res) => {
  const [shops, users] = await Promise.all([
    Shop.find().sort({ createdAt: -1 }),
    User.aggregate([{ $match: { shop: { $exists: true } } }, { $group: { _id: '$shop', users: { $sum: 1 } } }]),
  ]);
  const userCount = new Map(users.map((r) => [String(r._id), r.users]));

  let collected = 0;
  const counts = { active: 0, grace: 0, pending: 0, expired: 0, suspended: 0, endingSoon: 0 };
  const data = shops.map((shop) => {
    const row = shopRow(shop, userCount.get(String(shop._id)) || 0);
    if (!shop.isDemo) {
      collected += row.collected;
      counts[row.status] += 1;
      if (row.status === 'active' && row.daysLeft <= 7) counts.endingSoon += 1;
    }
    return row;
  });
  res.json({ success: true, data, summary: { shops: data.filter((x) => !x.isDemo).length, ...counts, collected } });
};

/**
 * One action on a shop:
 * graceDays (free days after the plan ends) · removeGrace · extendMonths (e.g. paid offline) ·
 * suspend (with a reason) · reactivate.
 */
exports.update = async (req, res) => {
  const shop = await Shop.findById(req.params.id);
  if (!shop) throw ApiError.notFound('Shop not found');
  if (shop.isDemo) throw ApiError.badRequest('The demo shop is managed automatically');
  const { graceDays, removeGrace, extendMonths, suspend, reactivate, note } = req.body;
  const by = req.user.name;
  const log = (type, text) => shop.activity.push({ type, note: [text, note].filter(Boolean).join(' · '), by });
  let message;

  if (graceDays) {
    // Grace starts when access would otherwise end, so it never shortens a paid period.
    const from = latest(shop.currentPeriodEnd, shop.graceUntil);
    shop.graceUntil = new Date(from.getTime() + graceDays * DAY);
    log('grace', `${graceDays} grace ${graceDays === 1 ? 'day' : 'days'}, until ${shop.graceUntil.toDateString()}`);
    message = `${shop.name}: ${graceDays} grace ${graceDays === 1 ? 'day' : 'days'} given, open until ${shop.graceUntil.toDateString()}`;
  } else if (removeGrace) {
    if (!shop.graceUntil) throw ApiError.badRequest('This shop has no grace days');
    shop.graceUntil = undefined;
    log('grace_removed', 'Grace days removed');
    message = `${shop.name}: grace days removed`;
  } else if (extendMonths) {
    const { start, end } = Shop.extendPeriod(shop.currentPeriodEnd, extendMonths);
    shop.currentPeriodEnd = end;
    shop.graceUntil = undefined;
    shop.payments.push({ plan: shop.plan, amount: 0, orderId: `manual_${Date.now()}`, mode: 'manual', status: 'paid', periodStart: start, periodEnd: end, paidAt: new Date() });
    log('extend', `Plan extended by ${extendMonths} ${extendMonths === 1 ? 'month' : 'months'}, until ${end.toDateString()}`);
    message = `${shop.name}: plan extended until ${end.toDateString()}`;
  } else if (suspend) {
    if (!shop.isActive) throw ApiError.badRequest('This shop is already suspended');
    shop.isActive = false;
    shop.suspendReason = suspend;
    log('suspend', `Suspended: ${suspend}`);
    message = `${shop.name} suspended`;
  } else if (reactivate) {
    if (shop.isActive) throw ApiError.badRequest('This shop is not suspended');
    shop.isActive = true;
    shop.suspendReason = undefined;
    log('reactivate', 'Reactivated');
    message = `${shop.name} reactivated`;
  } else {
    throw ApiError.badRequest('Nothing to change');
  }

  if (shop.activity.length > KEEP_ACTIVITY) shop.activity = shop.activity.slice(-KEEP_ACTIVITY);
  await shop.save();
  res.json({ success: true, message, data: shopRow(shop, await User.countDocuments({ shop: shop._id })) });
};

// ---------- Offers to subscribers ----------

const AUDIENCE_FILTER = {
  all: () => true,
  active: (s) => s.status === 'active',
  grace: (s) => s.status === 'grace',
  expired: (s) => s.status === 'expired',
  pending: (s) => s.status === 'pending',
};

async function offerRows(offers) {
  // How many shops paid with each offer.
  const used = await Shop.aggregate([
    { $unwind: '$payments' },
    { $match: { 'payments.status': 'paid', 'payments.offer': { $in: offers.map((o) => o._id) } } },
    { $group: { _id: '$payments.offer', count: { $sum: 1 }, amount: { $sum: '$payments.amount' } } },
  ]);
  const usedBy = new Map(used.map((u) => [String(u._id), u]));
  return offers.map((o) => ({
    _id: o._id,
    title: o.title,
    message: o.message,
    discountPercent: o.discountPercent,
    plans: o.plans,
    audience: o.audience,
    recipients: o.shops.length,
    validUntil: o.validUntil,
    endedAt: o.endedAt,
    isLive: o.isLive,
    createdAt: o.createdAt,
    createdBy: o.createdBy,
    redeemed: usedBy.get(String(o._id))?.count || 0,
    redeemedAmount: usedBy.get(String(o._id))?.amount || 0,
  }));
}

exports.offers = async (_req, res) => {
  const offers = await PlatformOffer.find().sort({ createdAt: -1 }).limit(100);
  res.json({ success: true, data: await offerRows(offers) });
};

exports.createOffer = async (req, res) => {
  const { title, message, discountPercent = 0, plans = [], audience, shopIds = [], validDays } = req.body;
  const shops = await Shop.find({ isDemo: { $ne: true } });
  let recipients;
  if (audience === 'selected') {
    const wanted = new Set(shopIds.map(String));
    recipients = shops.filter((s) => wanted.has(String(s._id)));
  } else {
    // Suspended shops cannot sign in, so they only get an offer when picked by hand.
    recipients = shops.filter((s) => s.status !== 'suspended' && AUDIENCE_FILTER[audience](s));
  }
  if (!recipients.length) throw ApiError.badRequest('No subscriber matches this audience');

  const offer = await PlatformOffer.create({
    title,
    message,
    discountPercent,
    plans,
    audience,
    shops: recipients.map((s) => s._id),
    validUntil: new Date(Date.now() + validDays * DAY),
    createdBy: req.user.name,
  });
  res.status(201).json({ success: true, message: `Offer sent to ${recipients.length} ${recipients.length === 1 ? 'shop' : 'shops'}`, data: (await offerRows([offer]))[0] });
};

exports.endOffer = async (req, res) => {
  const offer = await PlatformOffer.findById(req.params.id);
  if (!offer) throw ApiError.notFound('Offer not found');
  if (!offer.endedAt) {
    offer.endedAt = new Date();
    await offer.save();
  }
  res.json({ success: true, message: 'Offer ended' });
};
