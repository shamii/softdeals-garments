/**
 * End-to-end API tests against an in-memory MongoDB.
 * Runs the whole suite twice: on a replica set (real transactions) and on a
 * standalone server (compensating-rollback fallback).
 */
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';
// Never use real messaging credentials from .env in tests (dotenv does not override set keys).
for (const k of ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_WHATSAPP_FROM', 'TWILIO_CONTENT_SID', 'WHATSAPP_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_TEMPLATE_NAME']) process.env[k] = '';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryReplSet, MongoMemoryServer } = require('mongodb-memory-server');

const { connectDB, supportsTransactions } = require('../src/config/db');
const { ensureTenancy } = require('../src/services/shopService');
const { createApp } = require('../src/app');
const { ensureAdmin } = require('../src/scripts/seedData');
const { runUnscoped } = require('../src/utils/tenant');
const crypto = require('crypto');

for (const mode of ['replset', 'standalone']) {
  describe(`API (${mode})`, () => {
    let mongo;
    let app;
    let token;
    const authed = (req) => req.set('Authorization', `Bearer ${token}`);

    before(async () => {
      mongo = mode === 'replset' ? await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } }) : await MongoMemoryServer.create();
      await connectDB(mongo.getUri('gs_test'));
      assert.equal(supportsTransactions(), mode === 'replset');
      await ensureTenancy();
      await ensureAdmin({ name: 'Admin', email: 'admin@test.com', password: 'Secret123' });
      app = createApp();
    });

    after(async () => {
      await mongoose.disconnect();
      await mongo.stop();
    });

    const newProduct = (over = {}) =>
      authed(request(app).post('/api/products')).send({
        name: 'Denim Jacket',
        category: 'Jackets',
        brand: 'Acme',
        size: 'L',
        color: 'Blue',
        purchasePrice: 500,
        sellingPrice: 1000,
        discount: 0,
        quantity: 10,
        ...over,
      });

    it('rejects bad credentials and unauthenticated requests', async () => {
      await request(app).post('/api/auth/login').send({ email: 'admin@test.com', password: 'nope' }).expect(401);
      await request(app).get('/api/products').expect(401);
    });

    it('logs in and returns the user', async () => {
      const res = await request(app).post('/api/auth/login').send({ email: 'ADMIN@test.com', password: 'Secret123' }).expect(200);
      token = res.body.token;
      assert.ok(token);
      assert.equal(res.body.user.password, undefined);
      const me = await authed(request(app).get('/api/auth/me')).expect(200);
      assert.equal(me.body.user.email, 'admin@test.com');
    });

    let p1;
    let p2;
    it('auto-generates sequential, unique product codes starting at P5425', async () => {
      p1 = (await newProduct().expect(201)).body.data;
      p2 = (await newProduct({ name: 'Cotton Tee', category: 'T-Shirts', size: 'M', sellingPrice: 400, purchasePrice: 150, quantity: 3 }).expect(201)).body.data;
      assert.equal(p1.code, 'P5425');
      assert.equal(p2.code, 'P5426');
      // Concurrent creation still yields unique codes.
      const many = await Promise.all(Array.from({ length: 8 }, (_, i) => newProduct({ name: `Bulk ${i}` })));
      const codes = many.map((r) => r.body.data.code);
      assert.equal(new Set(codes).size, 8);
    });

    it('validates product input and refuses editing code or stock directly', async () => {
      const bad = await newProduct({ size: 'XXXL', sellingPrice: -5 }).expect(400);
      assert.ok(bad.body.message);
      await authed(request(app).put(`/api/products/${p1._id}`)).send({ code: 'P1' }).expect(400);
      await authed(request(app).put(`/api/products/${p1._id}`)).send({ quantity: 999 }).expect(400);
    });

    it('searches by name or code and filters by category', async () => {
      const byCode = await authed(request(app).get('/api/products?search=p5426')).expect(200);
      assert.equal(byCode.body.data[0].code, 'P5426');
      const byCat = await authed(request(app).get('/api/products?category=T-Shirts')).expect(200);
      assert.ok(byCat.body.data.every((p) => p.category === 'T-Shirts'));
      const lookup = await authed(request(app).get('/api/products/lookup?q=P5425')).expect(200);
      assert.equal(lookup.body.data[0].code, 'P5425');
    });

    let sale;
    it('creates a sale with server-side totals, GST, invoice number and stock decrement', async () => {
      const res = await authed(request(app).post('/api/sales'))
        .send({
          items: [
            { productId: p1._id, quantity: 2, discountType: 'percent', discountValue: 10 }, // 2000 - 200 = 1800
            { productId: p2._id, quantity: 1, discountType: 'flat', discountValue: 50 }, // 400 - 50 = 350
          ],
          overallDiscountType: 'flat',
          overallDiscountValue: 150, // 2150 - 150 = 2000
          gstEnabled: true,
          gstRate: 5, // 100
          paymentMethod: 'CASH',
          amountReceived: 2500,
          customer: { name: 'Ravi', mobile: '9876543210' },
        })
        .expect(201);
      sale = res.body.data;
      assert.match(sale.invoiceNo, /^INV-\d{4}-000001$/);
      assert.equal(sale.subtotal, 2400);
      assert.equal(sale.itemDiscountTotal, 250);
      assert.equal(sale.taxableAmount, 2000);
      assert.equal(sale.gstAmount, 100);
      assert.equal(sale.cgst + sale.sgst, 100);
      assert.equal(sale.grandTotal, 2100);
      assert.equal(sale.changeReturned, 400);
      assert.equal(sale.loyaltyPointsEarned, 21);

      const prod = await authed(request(app).get(`/api/products/${p1._id}`)).expect(200);
      assert.equal(prod.body.data.quantity, 8);
      assert.equal(prod.body.movements[0].type, 'SALE');
      assert.equal(prod.body.movements[0].reference, sale.invoiceNo);

      const cust = await authed(request(app).get('/api/customers/mobile/9876543210')).expect(200);
      assert.equal(cust.body.data.totalSpent, 2100);
    });

    it('never sells more than available stock, and leaves no partial changes', async () => {
      const res = await authed(request(app).post('/api/sales'))
        .send({ items: [{ productId: p1._id, quantity: 1 }, { productId: p2._id, quantity: 50 }], paymentMethod: 'UPI' })
        .expect(409);
      assert.match(res.body.message, /Insufficient stock/);
      const p1Now = (await authed(request(app).get(`/api/products/${p1._id}`))).body.data;
      assert.equal(p1Now.quantity, 8);
      const list = await authed(request(app).get('/api/sales')).expect(200);
      assert.equal(list.body.meta.total, 1);
    });

    it('handles concurrent checkouts of the last units correctly', async () => {
      // p2 has 2 left. Fire 5 simultaneous single-unit sales.
      const results = await Promise.all(
        Array.from({ length: 5 }, () => authed(request(app).post('/api/sales')).send({ items: [{ productId: p2._id, quantity: 1 }], paymentMethod: 'CARD' }))
      );
      const ok = results.filter((r) => r.status === 201).length;
      assert.equal(ok, 2, `expected exactly 2 successful sales, got statuses ${results.map((r) => r.status)}`);
      const p2Now = (await authed(request(app).get(`/api/products/${p2._id}`))).body.data;
      assert.equal(p2Now.quantity, 0);
    });

    it('price updates do not change existing invoices', async () => {
      await authed(request(app).patch(`/api/products/${p1._id}/price`)).send({ sellingPrice: 1500 }).expect(200);
      const inv = await authed(request(app).get(`/api/sales/${sale.invoiceNo}`)).expect(200);
      assert.equal(inv.body.data.items[0].rate, 1000);
      assert.equal(inv.body.data.grandTotal, 2100);
    });

    it('restocks and adjusts inventory with history, never below zero', async () => {
      await authed(request(app).post(`/api/inventory/${p1._id}/restock`)).send({ quantity: 12, note: 'Supplier delivery' }).expect(200);
      await authed(request(app).post(`/api/inventory/${p1._id}/adjust`)).send({ direction: 'OUT', quantity: 1000, reason: 'Recount' }).expect(409);
      const adj = await authed(request(app).post(`/api/inventory/${p1._id}/adjust`)).send({ direction: 'OUT', quantity: 2, reason: 'Damaged' }).expect(200);
      assert.equal(adj.body.data.quantity, 18);
      const hist = await authed(request(app).get(`/api/inventory/movements?product=${p1._id}`)).expect(200);
      assert.deepEqual(hist.body.data.map((m) => m.type), ['ADJUSTMENT_OUT', 'RESTOCK', 'SALE', 'INITIAL']);
    });

    it('cancels a sale, restoring stock and customer stats, exactly once', async () => {
      const res = await authed(request(app).post(`/api/sales/${sale._id}/cancel`)).send({ reason: 'Customer returned items' }).expect(200);
      assert.equal(res.body.data.status, 'CANCELLED');
      assert.equal(res.body.data.auditLog.at(-1).action, 'CANCELLED');
      const p1Now = (await authed(request(app).get(`/api/products/${p1._id}`))).body.data;
      assert.equal(p1Now.quantity, 20);
      const cust = await authed(request(app).get('/api/customers/mobile/9876543210')).expect(200);
      assert.equal(cust.body.data.totalSpent, 0);
      assert.equal(cust.body.data.loyaltyPoints, 0);
      await authed(request(app).post(`/api/sales/${sale._id}/cancel`)).send({ reason: 'again please' }).expect(409);
    });

    it('removing a product keeps its sales history', async () => {
      await authed(request(app).delete(`/api/products/${p2._id}`)).expect(200);
      const list = await authed(request(app).get('/api/products?search=P5426')).expect(200);
      assert.equal(list.body.data.length, 0);
      const sales = await authed(request(app).get('/api/sales?search=P5426')).expect(200);
      assert.ok(sales.body.data.length >= 1);
      await authed(request(app).post('/api/sales')).send({ items: [{ productId: p2._id, quantity: 1 }], paymentMethod: 'CASH' }).expect(404);
      // A new product never reuses the removed code.
      const next = (await newProduct({ name: 'After delete' }).expect(201)).body.data;
      assert.notEqual(next.code, 'P5426');
    });

    it('bulk-changes selling prices of all active products by a percentage', async () => {
      await authed(request(app).post('/api/products/bulk-price')).send({ percent: 0 }).expect(400);
      await authed(request(app).post('/api/products/bulk-price')).send({ percent: -95 }).expect(400);
      const active = (await authed(request(app).get('/api/products?limit=200')).expect(200)).body.data;
      const before = Object.fromEntries(active.map((p) => [p._id, p.sellingPrice]));
      const deletedBefore = (await runUnscoped(() => mongoose.model('Product').findById(p2._id).exec())).sellingPrice;

      const res = await authed(request(app).post('/api/products/bulk-price')).send({ percent: 10 }).expect(200);
      assert.equal(res.body.data.updated, active.length);

      const after = (await authed(request(app).get('/api/products?limit=200')).expect(200)).body.data;
      for (const p of after) assert.equal(p.sellingPrice, Math.round(before[p._id] * 1.1 * 100) / 100);
      const p1Now = (await authed(request(app).get(`/api/products/${p1._id}`)).expect(200)).body.data;
      assert.equal(p1Now.sellingPrice, 1650);
      assert.equal(p1Now.priceHistory.at(-1).sellingPrice, 1650);
      assert.equal(p1Now.purchasePrice, 500);
      // Removed products and existing invoices are untouched.
      assert.equal((await runUnscoped(() => mongoose.model('Product').findById(p2._id).exec())).sellingPrice, deletedBefore);
      const inv = await authed(request(app).get(`/api/sales/${sale.invoiceNo}`)).expect(200);
      assert.equal(inv.body.data.items[0].rate, 1000);
    });

    it('creates WhatsApp offers for opted-in customers only, with links and API sending', async () => {
      const add = (body) => authed(request(app).post('/api/customers')).send(body).expect(201);
      const a = (await add({ name: 'Asha Rao', mobile: '9000000001', whatsappOptIn: true })).body.data;
      await add({ name: 'Bala K', mobile: '919000000002', whatsappOptIn: true });
      const c = (await add({ name: 'Chitra', mobile: '9000000003' })).body.data;
      assert.ok(a.whatsappOptInAt);
      assert.equal(c.whatsappOptIn, false);

      const aud = await authed(request(app).get('/api/offers/audience?audience=all')).expect(200);
      assert.equal(aud.body.data.count, 2);
      await authed(request(app).post('/api/offers')).send({ title: 'Big', message: 'Hi {name}', audience: 'top', minSpent: 1e9 }).expect(400);
      await authed(request(app).put('/api/settings')).send({ whatsappCountryCode: 'abc' }).expect(400);

      const created = await authed(request(app).post('/api/offers'))
        .send({ title: 'Diwali Sale', message: 'Hi {name}! 20% off at {shop} till {valid_till}.', validTill: '2030-11-15', audience: 'all' })
        .expect(201);
      const offer = created.body.data;
      assert.equal(offer.recipients.length, 2);
      const asha = offer.recipients.find((r) => r.mobile === '9000000001');
      const bala = offer.recipients.find((r) => r.mobile === '919000000002');
      assert.match(asha.text, /^Hi Asha! 20% off at .+ till 15 Nov 2030\.$/);
      assert.ok(asha.link.startsWith('https://wa.me/919000000001?text=Hi%20Asha'));
      assert.ok(bala.link.startsWith('https://wa.me/919000000002?text=')); // already international: no double prefix

      const marked = await authed(request(app).post(`/api/offers/${offer._id}/recipients/${asha._id}`)).send({ status: 'sent' }).expect(200);
      assert.equal(marked.body.data.status, 'sent');

      // Automatic sending: refused until configured, then sends the rest through the Cloud API.
      await authed(request(app).post(`/api/offers/${offer._id}/send-api`)).expect(400);
      const { env } = require('../src/config/env');
      const saved = { ...env.whatsapp };
      const realFetch = global.fetch;
      const calls = [];
      Object.assign(env.whatsapp, { token: 't', phoneNumberId: '123', templateName: 'shop_offer' });
      global.fetch = async (url, opts) => {
        calls.push({ url, body: JSON.parse(opts.body) });
        return { ok: true, status: 200, json: async () => ({ messages: [{ id: 'wamid.1' }] }) };
      };
      try {
        const sent = await authed(request(app).post(`/api/offers/${offer._id}/send-api`)).expect(200);
        assert.deepEqual(sent.body.data, { sent: 1, failed: 0, remaining: 0, errors: [] });
      } finally {
        global.fetch = realFetch;
        Object.assign(env.whatsapp, saved);
      }
      assert.equal(calls.length, 1); // Asha was already sent by link
      assert.match(calls[0].url, /\/123\/messages$/);
      assert.equal(calls[0].body.to, '919000000002');
      assert.equal(calls[0].body.template.name, 'shop_offer');
      assert.deepEqual(calls[0].body.template.components[0].parameters.map((p) => p.text).slice(0, 1), ['Bala']);

      const detail = await authed(request(app).get(`/api/offers/${offer._id}`)).expect(200);
      assert.deepEqual(detail.body.data.counts, { pending: 0, opened: 0, sent: 2, failed: 0 });
      const list = await authed(request(app).get('/api/offers')).expect(200);
      assert.equal(list.body.data[0].sent, 2);

      // Twilio: takes priority, sends form-encoded WhatsApp messages, and late failures are picked up on view.
      const savedTw = { ...env.twilio };
      const twCalls = [];
      Object.assign(env.twilio, { accountSid: 'ACtest', authToken: 'secret', whatsappFrom: '+1 320 314 0353', contentSid: '' });
      global.fetch = async (url, opts = {}) => {
        twCalls.push({ url, method: opts.method || 'GET', body: opts.body ? Object.fromEntries(new URLSearchParams(opts.body)) : null, auth: opts.headers?.Authorization });
        if (opts.method === 'POST') return { ok: true, status: 201, json: async () => ({ sid: `SM${twCalls.length}`, status: 'queued' }) };
        return { ok: true, status: 200, json: async () => ({ status: 'undelivered', error_code: 63016 }) };
      };
      try {
        const tw = await authed(request(app).post('/api/offers')).send({ title: 'Twilio', message: 'Hi {name}!\nNew stock in.', audience: 'all' }).expect(201);
        // One customer at a time (the "Send" button on each row), then the rest.
        const first = tw.body.data.recipients[0];
        const one = await authed(request(app).post(`/api/offers/${tw.body.data._id}/send-api`)).send({ recipientId: first._id }).expect(200);
        assert.deepEqual(one.body.data, { sent: 1, failed: 0, remaining: 1, errors: [] });
        await authed(request(app).post(`/api/offers/${tw.body.data._id}/send-api`)).send({ recipientId: first._id }).expect(400); // already sent
        const sent = await authed(request(app).post(`/api/offers/${tw.body.data._id}/send-api`)).expect(200);
        assert.deepEqual(sent.body.data, { sent: 1, failed: 0, remaining: 0, errors: [] });
        assert.match(twCalls[0].url, /\/Accounts\/ACtest\/Messages\.json$/);
        assert.equal(twCalls[0].auth, `Basic ${Buffer.from('ACtest:secret').toString('base64')}`);
        assert.equal(twCalls[0].body.From, 'whatsapp:+13203140353');
        assert.ok(['whatsapp:+919000000001', 'whatsapp:+919000000002'].includes(twCalls[0].body.To));
        assert.match(twCalls[0].body.Body, /^Hi (Asha|Bala)!\nNew stock in\.$/);

        const viewed = await authed(request(app).get(`/api/offers/${tw.body.data._id}`)).expect(200);
        assert.equal(viewed.body.provider, 'twilio');
        assert.equal(viewed.body.data.counts.failed, 2);
        assert.match(viewed.body.data.recipients[0].error, /^Twilio 63016: Outside the 24-hour window/);
        assert.equal(twCalls.filter((c) => c.method === 'GET').length, 2);
      } finally {
        global.fetch = realFetch;
        Object.assign(env.twilio, savedTw);
      }

      // Withdrawing consent removes the customer from future audiences.
      await authed(request(app).put(`/api/customers/${a._id}`)).send({ whatsappOptIn: false }).expect(200);
      assert.equal((await authed(request(app).get('/api/offers/audience')).expect(200)).body.data.count, 1);
    });

    it('serves dashboard and sales reports', async () => {
      const dash = await authed(request(app).get('/api/reports/dashboard')).expect(200);
      assert.equal(dash.body.data.trend.length, 14);
      assert.ok(dash.body.data.stock.products >= 10);
      for (const period of ['daily', 'weekly', 'monthly']) {
        const rep = await authed(request(app).get(`/api/reports/sales?period=${period}`)).expect(200);
        assert.equal(rep.body.data.summary.invoices, 2);
      }
    });

    it('subscriptions: signup, test-mode payment, and per-shop data isolation', async () => {
      const signup = { shopName: 'Second Shop', ownerName: 'Neha', email: 'neha@second.com', phone: '9000000002', password: 'Secret123', plan: 'quarterly' };
      const res = await request(app).post('/api/auth/signup').send(signup).expect(201);
      assert.equal(res.body.shop.status, 'pending');
      await request(app).post('/api/auth/signup').send(signup).expect(409);
      const b = (r) => r.set('Authorization', `Bearer ${res.body.token}`);

      // No plan yet: shop data is locked, billing is open.
      const locked = await b(request(app).get('/api/products')).expect(402);
      assert.equal(locked.body.code, 'SUBSCRIPTION_REQUIRED');
      const plans = (await request(app).get('/api/billing/plans').expect(200)).body;
      assert.deepEqual(plans.data.map((p) => [p.id, p.price]), [['monthly', 499], ['quarterly', 1299], ['yearly', 4999]]);
      assert.equal(plans.testMode, true);

      const order = (await b(request(app).post('/api/billing/order')).send({ plan: 'quarterly' }).expect(200)).body.data;
      assert.equal(order.mode, 'test');
      assert.equal(order.amount, 129900);
      const paid = (await b(request(app).post('/api/billing/verify')).send({ orderId: order.orderId }).expect(200)).body.data;
      assert.equal(paid.status, 'active');
      assert.ok(paid.daysLeft >= 89 && paid.daysLeft <= 92);
      const again = (await b(request(app).post('/api/billing/verify')).send({ orderId: order.orderId }).expect(200)).body.data;
      assert.equal(again.currentPeriodEnd, paid.currentPeriodEnd); // no double extension

      // The new shop starts with the 50-product starter catalogue (with opening stock),
      // no sales, and its own product codes and customers.
      const starter = (await b(request(app).get('/api/products?limit=100')).expect(200)).body;
      assert.equal(starter.meta.total, 50);
      const codes = starter.data.map((p) => p.code).sort();
      assert.equal(codes[0], 'P5425');
      assert.equal(codes.at(-1), 'P5474');
      assert.ok(starter.data.every((p) => p.quantity > 0 && p.sellingPrice > p.purchasePrice));
      const opening = (await b(request(app).get('/api/inventory/movements?limit=100')).expect(200)).body;
      assert.equal(opening.meta.total, 50);
      assert.equal((await b(request(app).get('/api/sales')).expect(200)).body.data.length, 0);
      const bp = (await b(request(app).post('/api/products')).send({ name: 'Kurta', category: 'Ethnic', size: 'M', color: 'Red', purchasePrice: 100, sellingPrice: 200, quantity: 3 }).expect(201)).body.data;
      assert.equal(bp.code, 'P5475'); // continues after the starter catalogue
      const aCustomer = (await authed(request(app).post('/api/customers')).send({ name: 'Same Mobile A', mobile: '9000000777' }).expect(201)).body.data;
      await b(request(app).post('/api/customers')).send({ name: 'Same Mobile B', mobile: '9000000777' }).expect(201);
      assert.equal((await b(request(app).get('/api/customers/mobile/9000000777')).expect(200)).body.data.name, 'Same Mobile B');

      // Neither shop can see or touch the other's records.
      await authed(request(app).get(`/api/products/${bp._id}`)).expect(404);
      await b(request(app).get(`/api/customers/${aCustomer._id}`)).expect(404);
      await b(request(app).put(`/api/customers/${aCustomer._id}`)).send({ name: 'Hacked' }).expect(404);
      const aList = (await authed(request(app).get('/api/products?limit=200')).expect(200)).body.data;
      assert.ok(!aList.some((p) => p._id === bp._id));
      assert.equal((await b(request(app).get('/api/settings')).expect(200)).body.data.shopName, 'Second Shop');
      assert.notEqual((await authed(request(app).get('/api/settings')).expect(200)).body.data.shopName, 'Second Shop');
      const bDash = (await b(request(app).get('/api/reports/dashboard')).expect(200)).body.data;
      assert.equal(bDash.stock.products, 51);

      // Expired plan locks the data again.
      await runUnscoped(() => mongoose.model('Shop').updateOne({ email: 'neha@second.com' }, { $set: { currentPeriodEnd: new Date(Date.now() - 1000) } }));
      assert.equal((await b(request(app).get('/api/products')).expect(402)).body.code, 'SUBSCRIPTION_REQUIRED');
      assert.equal((await b(request(app).get('/api/auth/me')).expect(200)).body.shop.status, 'expired');
    });

    it('subscriptions: Razorpay orders need a valid signature', async () => {
      const { env } = require('../src/config/env');
      const saved = { ...env.razorpay };
      const realFetch = global.fetch;
      Object.assign(env.razorpay, { keyId: 'rzp_test_dummy', keySecret: 'dummy_secret' });
      let sent;
      global.fetch = async (url, opts) => {
        sent = { url, body: JSON.parse(opts.body) };
        return { ok: true, json: async () => ({ id: 'order_RZP123', amount: sent.body.amount }) };
      };
      try {
        const res = await request(app).post('/api/auth/signup').send({ shopName: 'Third Shop', ownerName: 'Ravi', email: 'ravi@third.com', phone: '9000000003', password: 'Secret123' }).expect(201);
        const c = (r) => r.set('Authorization', `Bearer ${res.body.token}`);
        const order = (await c(request(app).post('/api/billing/order')).send({ plan: 'yearly' }).expect(200)).body.data;
        assert.equal(order.mode, 'razorpay');
        assert.equal(order.keyId, 'rzp_test_dummy');
        assert.equal(sent.url, 'https://api.razorpay.com/v1/orders');
        assert.equal(sent.body.amount, 499900);

        await c(request(app).post('/api/billing/verify')).send({ orderId: 'order_RZP123', paymentId: 'pay_1', signature: 'forged' }).expect(400);
        await c(request(app).post('/api/billing/verify')).send({ orderId: 'order_RZP123' }).expect(400);
        const signature = crypto.createHmac('sha256', 'dummy_secret').update('order_RZP123|pay_1').digest('hex');
        const ok = (await c(request(app).post('/api/billing/verify')).send({ orderId: 'order_RZP123', paymentId: 'pay_1', signature }).expect(200)).body.data;
        assert.equal(ok.status, 'active');
        assert.equal(ok.plan, 'yearly');
        const status = (await c(request(app).get('/api/billing/status')).expect(200)).body.data;
        assert.equal(status.payments.length, 1);
        assert.equal(status.payments[0].paymentId, 'pay_1');
      } finally {
        global.fetch = realFetch;
        Object.assign(env.razorpay, saved);
      }
    });

    it('platform owner sees every shop but no shop data; demo login uses its own shop', async () => {
      await runUnscoped(() => mongoose.model('User').create({ name: 'Owner', email: 'owner@platform.com', password: 'Secret123', role: 'superadmin' }));
      const owner = (await request(app).post('/api/auth/login').send({ email: 'owner@platform.com', password: 'Secret123' }).expect(200)).body;
      assert.equal(owner.shop, null);
      const o = (r) => r.set('Authorization', `Bearer ${owner.token}`);
      const list = (await o(request(app).get('/api/platform/shops')).expect(200)).body;
      assert.ok(list.data.length >= 3);
      assert.ok(list.data.some((s) => s.name === 'Second Shop' && s.status === 'expired'));
      await o(request(app).get('/api/products')).expect(403);
      await authed(request(app).get('/api/platform/shops')).expect(403);

      const second = list.data.find((s) => s.name === 'Second Shop');
      await o(request(app).patch(`/api/platform/shops/${second._id}`)).send({ extendMonths: 1 }).expect(200);
      const neha = (await request(app).post('/api/auth/login').send({ email: 'neha@second.com', password: 'Secret123' }).expect(200)).body;
      assert.equal(neha.shop.status, 'active');

      const demo = (await request(app).post('/api/auth/demo').send({ role: 'staff' }).expect(200)).body;
      assert.equal(demo.user.role, 'staff');
      assert.equal(demo.shop.isDemo, true);
      const d = (r) => r.set('Authorization', `Bearer ${demo.token}`);
      const demoProducts = (await d(request(app).get('/api/products?limit=200')).expect(200)).body.data;
      assert.ok(demoProducts.length > 5);
      assert.ok(!demoProducts.some((p) => p.name === 'Kurta' || p.name === 'Denim Jacket'));
      await d(request(app).put('/api/auth/password')).send({ currentPassword: 'x', newPassword: 'Another123' }).expect(403);
    });

    it('super admin: grace days, suspension and offers, but no shop data', async () => {
      const owner = (await request(app).post('/api/auth/login').send({ email: 'owner@platform.com', password: 'Secret123' }).expect(200)).body;
      const o = (r) => r.set('Authorization', `Bearer ${owner.token}`);

      // No products, bills, inventory, customers or reports for the platform owner.
      for (const path of ['/api/products', '/api/sales', '/api/inventory/movements', '/api/inventory/summary', '/api/customers', '/api/reports/dashboard', '/api/reports/sales?period=daily', '/api/offers']) {
        await o(request(app).get(path)).expect(403);
      }
      await o(request(app).post('/api/sales')).send({ items: [] }).expect(403);
      const list = (await o(request(app).get('/api/platform/shops')).expect(200)).body;
      for (const field of ['products', 'sales', 'salesRevenue']) assert.ok(!(field in list.data[0]), `platform list must not show ${field}`);

      // A new shop that has not paid is locked; grace days open it.
      const fourth = (await request(app).post('/api/auth/signup').send({ shopName: 'Fourth Shop', ownerName: 'Zoya', email: 'zoya@fourth.com', phone: '9000000004', password: 'Secret123' }).expect(201)).body;
      const z = (r) => r.set('Authorization', `Bearer ${fourth.token}`);
      await z(request(app).get('/api/products')).expect(402);
      const shopUrl = `/api/platform/shops/${fourth.shop._id}`;
      await o(request(app).patch(shopUrl)).send({ graceDays: 0 }).expect(400);
      await o(request(app).patch(shopUrl)).send({ graceDays: 3, suspend: 'two actions' }).expect(400);
      const graced = (await o(request(app).patch(shopUrl)).send({ graceDays: 3, note: 'asked on call' }).expect(200)).body.data;
      assert.equal(graced.status, 'grace');
      assert.equal(graced.daysLeft, 3);
      assert.match(graced.activity[0].note, /3 grace days.*asked on call/);
      assert.equal((await z(request(app).get('/api/auth/me')).expect(200)).body.shop.status, 'grace');
      await z(request(app).get('/api/products')).expect(200);
      await o(request(app).patch(shopUrl)).send({ removeGrace: true }).expect(200);
      await z(request(app).get('/api/products')).expect(402);

      // Suspension blocks sign-in and shows the reason; reactivation restores it.
      await o(request(app).patch(shopUrl)).send({ suspend: 'x' }).expect(400);
      await o(request(app).patch(shopUrl)).send({ suspend: 'Payment dispute' }).expect(200);
      const blocked = await request(app).post('/api/auth/login').send({ email: 'zoya@fourth.com', password: 'Secret123' }).expect(403);
      assert.match(blocked.body.message, /suspended: Payment dispute/);
      await z(request(app).get('/api/billing/status')).expect(403);
      await o(request(app).patch(shopUrl)).send({ reactivate: true }).expect(200);
      await request(app).post('/api/auth/login').send({ email: 'zoya@fourth.com', password: 'Secret123' }).expect(200);
      const demoShop = list.data.find((s) => s.isDemo);
      if (demoShop) await o(request(app).patch(`/api/platform/shops/${demoShop._id}`)).send({ graceDays: 5 }).expect(400);

      // An offer reaches only its recipients and cuts the price at checkout.
      const shops = (await o(request(app).get('/api/platform/shops')).expect(200)).body.data;
      const second = shops.find((s) => s.name === 'Second Shop');
      const neha = (await request(app).post('/api/auth/login').send({ email: 'neha@second.com', password: 'Secret123' }).expect(200)).body;
      await o(request(app).post('/api/platform/offers')).send({ title: 'Yearly deal', message: '20% off yearly', audience: 'selected', shopIds: [], validDays: 7 }).expect(400);
      await authed(request(app).post('/api/platform/offers')).send({ title: 'Yearly deal', message: '20% off yearly', audience: 'all', validDays: 7 }).expect(403);
      const sentOffer = (await o(request(app).post('/api/platform/offers')).send({ title: 'Yearly deal', message: 'Get 20% off the yearly plan this week.', discountPercent: 20, plans: ['yearly'], audience: 'selected', shopIds: [fourth.shop._id], validDays: 7 }).expect(201)).body;
      assert.equal(sentOffer.data.recipients, 1);
      assert.equal((await z(request(app).get('/api/billing/offers')).expect(200)).body.data.length, 1);
      assert.equal((await request(app).get('/api/billing/offers').set('Authorization', `Bearer ${neha.token}`).expect(200)).body.data.length, 0);
      const st = (await z(request(app).get('/api/billing/status')).expect(200)).body.data;
      assert.deepEqual(st.plans.map((p) => p.price), [499, 1299, 3999]);

      // Grace then payment: the paid plan replaces the grace days.
      await o(request(app).patch(shopUrl)).send({ graceDays: 2 }).expect(200);
      const order = (await z(request(app).post('/api/billing/order')).send({ plan: 'yearly' }).expect(200)).body.data;
      assert.equal(order.amount, 399900);
      const paid = (await z(request(app).post('/api/billing/verify')).send({ orderId: order.orderId }).expect(200)).body.data;
      assert.equal(paid.status, 'active');
      assert.equal(paid.graceUntil, null);
      const history = (await z(request(app).get('/api/billing/status')).expect(200)).body.data.payments;
      assert.equal(history[0].amount, 3999);
      assert.equal(history[0].listPrice, 4999);
      const offers = (await o(request(app).get('/api/platform/offers')).expect(200)).body.data;
      assert.equal(offers[0].redeemed, 1);
      assert.equal(offers[0].redeemedAmount, 3999);

      await o(request(app).post(`/api/platform/offers/${sentOffer.data._id}/end`)).expect(200);
      assert.equal((await z(request(app).get('/api/billing/offers')).expect(200)).body.data.length, 0);
      assert.equal((await z(request(app).get('/api/billing/status')).expect(200)).body.data.plans[2].price, 4999);
      assert.ok(second);
    });

    it('logout invalidates the token', async () => {
      await authed(request(app).post('/api/auth/logout')).expect(200);
      await authed(request(app).get('/api/auth/me')).expect(401);
    });
  });
}
