const Shop = require('../models/Shop');
const { createOrder, verifyPayment, isTestMode, PLANS } = require('../services/subscriptionService');
const { shopSummary } = require('../services/shopService');

exports.plans = async (_req, res) => {
  res.json({ success: true, data: Object.values(PLANS), testMode: isTestMode() });
};

exports.status = async (req, res) => {
  const shop = await Shop.findById(req.shop._id);
  const payments = shop.payments
    .filter((p) => p.status === 'paid')
    .sort((a, b) => (b.paidAt || b.createdAt) - (a.paidAt || a.createdAt))
    .map((p) => ({ _id: p._id, plan: p.plan, planName: PLANS[p.plan]?.name, amount: p.amount, mode: p.mode, paymentId: p.paymentId, paidAt: p.paidAt, periodStart: p.periodStart, periodEnd: p.periodEnd }));
  res.json({ success: true, data: { shop: shopSummary(shop), payments, plans: Object.values(PLANS), testMode: isTestMode() } });
};

exports.order = async (req, res) => {
  res.json({ success: true, data: await createOrder(req.shop, req.body.plan) });
};

exports.verify = async (req, res) => {
  const shop = await verifyPayment(req.shop, req.body);
  res.json({ success: true, data: shopSummary(shop), message: `Payment received. Your plan is active until ${shop.currentPeriodEnd.toDateString()}.` });
};
