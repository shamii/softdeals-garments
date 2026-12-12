const Shop = require('../models/Shop');
const User = require('../models/User');
const Sale = require('../models/Sale');
const Product = require('../models/Product');
const ApiError = require('../utils/ApiError');

const { PLANS } = Shop;

/** Platform owner: every subscriber shop with its plan, payments and usage. */
exports.shops = async (_req, res) => {
  const [shops, users, sales, products] = await Promise.all([
    Shop.find().sort({ createdAt: -1 }),
    User.aggregate([{ $match: { shop: { $exists: true } } }, { $group: { _id: '$shop', users: { $sum: 1 } } }]),
    Sale.aggregate([{ $match: { status: 'COMPLETED' } }, { $group: { _id: '$shop', sales: { $sum: 1 }, revenue: { $sum: '$grandTotal' } } }]),
    Product.aggregate([{ $match: { isDeleted: false } }, { $group: { _id: '$shop', products: { $sum: 1 } } }]),
  ]);
  const by = (rows) => new Map(rows.map((r) => [String(r._id), r]));
  const u = by(users);
  const s = by(sales);
  const p = by(products);

  let collected = 0;
  const counts = { active: 0, pending: 0, expired: 0, suspended: 0 };
  const data = shops.map((shop) => {
    const paid = shop.payments.filter((x) => x.status === 'paid' && x.mode !== 'manual');
    const total = paid.reduce((sum, x) => sum + x.amount, 0);
    if (!shop.isDemo) {
      collected += paid.filter((x) => x.mode === 'razorpay').reduce((sum, x) => sum + x.amount, 0);
      counts[shop.status] += 1;
    }
    const id = String(shop._id);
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
      isDemo: shop.isDemo,
      createdAt: shop.createdAt,
      paidTotal: total,
      lastPayment: paid.at(-1) ? { amount: paid.at(-1).amount, mode: paid.at(-1).mode, paidAt: paid.at(-1).paidAt } : null,
      users: u.get(id)?.users || 0,
      products: p.get(id)?.products || 0,
      sales: s.get(id)?.sales || 0,
      salesRevenue: s.get(id)?.revenue || 0,
    };
  });
  res.json({ success: true, data, summary: { shops: data.filter((x) => !x.isDemo).length, ...counts, collected } });
};

/** Extend a shop's plan by hand (e.g. paid offline) or suspend / reactivate it. */
exports.update = async (req, res) => {
  const shop = await Shop.findById(req.params.id);
  if (!shop) throw ApiError.notFound('Shop not found');
  const { extendMonths, isActive } = req.body;
  if (typeof isActive === 'boolean') shop.isActive = isActive;
  if (extendMonths) {
    const { start, end } = Shop.extendPeriod(shop.currentPeriodEnd, extendMonths);
    shop.currentPeriodEnd = end;
    shop.payments.push({ plan: shop.plan, amount: 0, orderId: `manual_${Date.now()}`, mode: 'manual', status: 'paid', periodStart: start, periodEnd: end, paidAt: new Date() });
  }
  await shop.save();
  res.json({ success: true, message: 'Shop updated' });
};
