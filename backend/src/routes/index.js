const express = require('express');
const rateLimit = require('express-rate-limit');
const { asyncHandler: h } = require('../utils/helpers');
const { validate, idParams, z } = require('../middleware/validate');
const { protect, requireRole, requireSubscription } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const s = require('./schemas');

const auth = require('../controllers/authController');
const products = require('../controllers/productController');
const inventory = require('../controllers/inventoryController');
const sales = require('../controllers/saleController');
const customers = require('../controllers/customerController');
const offers = require('../controllers/offerController');
const settings = require('../controllers/settingController');
const reports = require('../controllers/reportController');
const billing = require('../controllers/billingController');
const platform = require('../controllers/platformController');

const router = express.Router();
const adminOnly = requireRole('admin');

router.get('/health', (_req, res) => res.json({ success: true, status: 'ok', time: new Date().toISOString() }));

// ---------- Auth ----------
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many login attempts. Try again in 15 minutes.' } });
router.post('/auth/login', loginLimiter, validate({ body: s.login }), h(auth.login));
const signupLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many sign-ups from this network. Try again later.' } });
router.post('/auth/signup', signupLimiter, validate({ body: s.signup }), h(auth.signup));
router.post('/auth/demo', loginLimiter, validate({ body: s.demoLogin }), h(auth.demo));
router.get('/billing/plans', h(billing.plans));
router.get('/auth/me', protect, h(auth.me));
router.post('/auth/logout', protect, h(auth.logout));
router.put('/auth/password', protect, validate({ body: s.changePassword }), h(auth.changePassword));

// Everything below requires login.
router.use(protect);

// ---------- Subscription (works while the plan is unpaid or expired) ----------
router.get('/billing/status', requireRole('admin', 'staff'), h(billing.status));
router.post('/billing/order', adminOnly, validate({ body: s.billingOrder }), h(billing.order));
router.post('/billing/verify', adminOnly, validate({ body: s.billingVerify }), h(billing.verify));
router.get('/billing/offers', requireRole('admin', 'staff'), h(billing.offers));

// ---------- Platform owner (subscribers, plans and offers; never shop data) ----------
const ownerOnly = requireRole('superadmin');
router.get('/platform/shops', ownerOnly, h(platform.shops));
router.patch('/platform/shops/:id', ownerOnly, validate({ params: idParams, body: s.platformShopUpdate }), h(platform.update));
router.get('/platform/offers', ownerOnly, h(platform.offers));
router.post('/platform/offers', ownerOnly, validate({ body: s.platformOffer }), h(platform.createOffer));
router.post('/platform/offers/:id/end', ownerOnly, validate({ params: idParams }), h(platform.endOffer));

// Shop profile: readable without a plan (the app header shows the shop name).
router.get('/settings', requireRole('admin', 'staff'), h(settings.get));

// Everything below needs an active subscription.
router.use(requireSubscription);

// ---------- Products ----------
router.get('/products', validate({ query: s.productQuery }), h(products.list));
router.get('/products/lookup', h(products.lookup));
router.get('/products/categories', h(products.categories));
router.get('/products/:id', validate({ params: idParams }), h(products.get));
router.post('/products', adminOnly, upload.single('image'), validate({ body: s.productCreate }), h(products.create));
router.post('/products/bulk-price', adminOnly, validate({ body: s.productBulkPrice }), h(products.bulkPrice));
router.put('/products/:id', adminOnly, upload.single('image'), validate({ params: idParams, body: s.productUpdate }), h(products.update));
router.patch('/products/:id/price', adminOnly, validate({ params: idParams, body: s.productPrice }), h(products.updatePrice));
router.delete('/products/:id', adminOnly, validate({ params: idParams }), h(products.remove));

// ---------- Inventory ----------
router.get('/inventory/summary', h(inventory.summary));
router.get('/inventory/low-stock', h(inventory.lowStock));
router.get('/inventory/movements', validate({ query: s.movementQuery }), h(inventory.movements));
router.post('/inventory/:id/restock', adminOnly, validate({ params: idParams, body: s.restock }), h(inventory.restock));
router.post('/inventory/:id/adjust', adminOnly, validate({ params: idParams, body: s.adjust }), h(inventory.adjust));

// ---------- Sales / POS ----------
router.get('/sales', validate({ query: s.saleQuery }), h(sales.list));
router.post('/sales', validate({ body: s.saleCreate }), h(sales.create));
router.get('/sales/:id', validate({ params: z.object({ id: z.string().trim().min(1).max(40) }) }), h(sales.get));
router.post('/sales/:id/cancel', adminOnly, validate({ params: idParams, body: s.saleCancel }), h(sales.cancel));

// ---------- Customers ----------
router.get('/customers', validate({ query: s.customerQuery }), h(customers.list));
router.get('/customers/mobile/:mobile', validate({ params: z.object({ mobile: z.string().regex(/^\d{10,15}$/) }) }), h(customers.findByMobile));
router.get('/customers/:id', validate({ params: idParams }), h(customers.get));
router.post('/customers', validate({ body: s.customer }), h(customers.create));
router.put('/customers/:id', validate({ params: idParams, body: s.customer.partial() }), h(customers.update));
router.delete('/customers/:id', adminOnly, validate({ params: idParams }), h(customers.remove));

// ---------- WhatsApp offers (admin) ----------
router.get('/offers/config', adminOnly, h(offers.config));
router.get('/offers/audience', adminOnly, validate({ query: s.offerAudience }), h(offers.audience));
router.get('/offers', adminOnly, h(offers.list));
router.post('/offers', adminOnly, validate({ body: s.offerCreate }), h(offers.create));
router.get('/offers/:id', adminOnly, validate({ params: idParams }), h(offers.get));
router.post('/offers/:id/recipients/:rid', adminOnly, validate({ params: z.object({ id: idParams.shape.id, rid: idParams.shape.id }), body: s.offerMark }), h(offers.mark));
router.post('/offers/:id/send-api', adminOnly, validate({ params: idParams, body: s.offerSendApi }), h(offers.sendApi));
router.delete('/offers/:id', adminOnly, validate({ params: idParams }), h(offers.remove));

// ---------- Reports ----------
router.get('/reports/dashboard', h(reports.dashboard));
router.get('/reports/sales', validate({ query: s.reportQuery }), h(reports.sales));

// ---------- Settings ----------
router.put('/settings', adminOnly, upload.single('logo'), validate({ body: s.settings }), h(settings.update));

module.exports = router;
