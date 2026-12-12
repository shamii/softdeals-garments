const crypto = require('crypto');
const Shop = require('../models/Shop');
const PlatformOffer = require('../models/PlatformOffer');
const ApiError = require('../utils/ApiError');
const { env } = require('../config/env');

const { PLANS, extendPeriod } = Shop;

/** Without Razorpay keys, checkout runs in test mode: no money is taken. */
const isTestMode = () => !(env.razorpay.keyId && env.razorpay.keySecret);

async function razorpayCreateOrder({ amountPaise, receipt, notes }) {
  const auth = Buffer.from(`${env.razorpay.keyId}:${env.razorpay.keySecret}`).toString('base64');
  const res = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: amountPaise, currency: 'INR', receipt, notes }),
    signal: AbortSignal.timeout(15000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.id) {
    console.error('[billing] Razorpay order failed:', res.status, body?.error?.description);
    throw new ApiError(502, 'Could not start the payment. Please try again in a moment.');
  }
  return body;
}

/** Prices for a shop: each plan with the best live platform offer applied. */
async function pricesFor(shopId) {
  const offers = await PlatformOffer.liveFor(shopId);
  return Object.values(PLANS).map((plan) => {
    const best = offers.filter((o) => o.coversPlan(plan.id)).sort((a, b) => b.discountPercent - a.discountPercent)[0];
    const price = best ? Math.max(1, Math.round((plan.price * (100 - best.discountPercent)) / 100)) : plan.price;
    return { ...plan, listPrice: plan.price, price, offer: best ? { _id: best._id, title: best.title, discountPercent: best.discountPercent, validUntil: best.validUntil } : null };
  });
}

/** Start a payment for `plan`: a Razorpay order (or a test order). */
async function createOrder(shop, planId) {
  if (!PLANS[planId]) throw ApiError.badRequest('Unknown plan');
  if (shop.isDemo) throw ApiError.forbidden('The demo shop cannot buy a plan. Sign up to create your own shop.');
  const plan = (await pricesFor(shop._id)).find((p) => p.id === planId);

  const test = isTestMode();
  const receipt = `sd_${shop._id.toString().slice(-8)}_${Date.now()}`;
  const order = test
    ? { id: `order_test_${crypto.randomBytes(8).toString('hex')}` }
    : await razorpayCreateOrder({ amountPaise: plan.price * 100, receipt, notes: { shopId: shop._id.toString(), plan: plan.id, ...(plan.offer && { offer: plan.offer._id.toString() }) } });

  await Shop.updateOne(
    { _id: shop._id },
    { $push: { payments: { plan: plan.id, amount: plan.price, listPrice: plan.listPrice, offer: plan.offer?._id, orderId: order.id, mode: test ? 'test' : 'razorpay', status: 'created' } } }
  );

  return {
    mode: test ? 'test' : 'razorpay',
    keyId: test ? null : env.razorpay.keyId,
    orderId: order.id,
    amount: plan.price * 100,
    currency: 'INR',
    plan,
    prefill: { name: shop.ownerName || shop.name, email: shop.email, contact: shop.phone },
    shopName: shop.name,
  };
}

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/**
 * Confirm a payment and extend the subscription. Razorpay payments must carry
 * a valid signature: HMAC-SHA256(order_id + "|" + payment_id, key_secret).
 * Safe to call twice for the same order (the second call changes nothing).
 */
async function verifyPayment(shop, { orderId, paymentId, signature }) {
  const fresh = await Shop.findById(shop._id);
  const payment = fresh.payments.find((p) => p.orderId === orderId);
  if (!payment) throw ApiError.notFound('Payment order not found');
  if (payment.status === 'paid') return fresh;

  if (payment.mode === 'razorpay') {
    if (!paymentId || !signature) throw ApiError.badRequest('Payment details are missing');
    const expected = crypto.createHmac('sha256', env.razorpay.keySecret).update(`${orderId}|${paymentId}`).digest('hex');
    if (!safeEqual(expected, signature)) throw ApiError.badRequest('Payment could not be verified. If money was deducted, contact support with your payment id.');
  } else if (payment.mode === 'test') {
    if (!isTestMode()) throw ApiError.badRequest('Test payments are disabled now that live payments are on');
  } else {
    throw ApiError.badRequest('This order cannot be paid online');
  }

  const { start, end } = extendPeriod(fresh.currentPeriodEnd, PLANS[payment.plan].months);
  // Conditional on the payment still being unpaid, so a retry cannot extend twice.
  const updated = await Shop.findOneAndUpdate(
    { _id: fresh._id, payments: { $elemMatch: { orderId, status: 'created' } } },
    {
      $set: {
        plan: payment.plan,
        currentPeriodEnd: end,
        graceUntil: null, // a paid plan replaces any grace days
        'payments.$.status': 'paid',
        'payments.$.paymentId': paymentId || `pay_test_${Date.now()}`,
        'payments.$.paidAt': new Date(),
        'payments.$.periodStart': start,
        'payments.$.periodEnd': end,
      },
    },
    { new: true }
  );
  return updated || Shop.findById(fresh._id);
}

module.exports = { createOrder, verifyPayment, pricesFor, isTestMode, PLANS };
