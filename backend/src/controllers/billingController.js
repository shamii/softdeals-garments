const Shop = require('../models/Shop');
const PlatformOffer = require('../models/PlatformOffer');
const { createOrder, verifyPayment, pricesFor, isTestMode, PLANS } = require('../services/subscriptionService');
const { shopSummary } = require('../services/shopService');

exports.plans = async (_req, res) => {
  res.json({ success: true, data: Object.values(PLANS), testMode: isTestMode() });
};

const offerView = (o) => ({ _id: o._id, title: o.title, message: o.message, discountPercent: o.discountPercent, plans: o.plans, validUntil: o.validUntil, createdAt: o.createdAt });

exports.status = async (req, res) => {
  const shop = await Shop.findById(req.shop._id);
  const payments = shop.payments
    .filter((p) => p.status === 'paid')
    .sort((a, b) => (b.paidAt || b.createdAt) - (a.paidAt || a.createdAt))
    .map((p) => ({ _id: p._id, plan: p.plan, planName: PLANS[p.plan]?.name, amount: p.amount, listPrice: p.listPrice, mode: p.mode, paymentId: p.paymentId, paidAt: p.paidAt, periodStart: p.periodStart, periodEnd: p.periodEnd }));
  const [plans, offers] = await Promise.all([pricesFor(shop._id), PlatformOffer.liveFor(shop._id)]);
  res.json({ success: true, data: { shop: shopSummary(shop), payments, plans, offers: offers.map(offerView), testMode: isTestMode() } });
};

/** Live offers from the platform owner for the signed-in shop (shown as a banner). */
exports.offers = async (req, res) => {
  res.json({ success: true, data: (await PlatformOffer.liveFor(req.shop._id)).map(offerView) });
};

exports.order = async (req, res) => {
  res.json({ success: true, data: await createOrder(req.shop, req.body.plan) });
};

exports.verify = async (req, res) => {
  const shop = await verifyPayment(req.shop, req.body);
  res.json({ success: true, data: shopSummary(shop), message: `Payment received. Your plan is active until ${shop.currentPeriodEnd.toDateString()}.` });
};
