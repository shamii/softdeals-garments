/**
 * End-to-end API tests against an in-memory MongoDB.
 * Runs the whole suite twice: on a replica set (real transactions) and on a
 * standalone server (compensating-rollback fallback).
 */
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-test-secret-test-secret-123';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryReplSet, MongoMemoryServer } = require('mongodb-memory-server');

const { connectDB, supportsTransactions } = require('../src/config/db');
const { initCounters } = require('../src/models/Counter');
const { createApp } = require('../src/app');
const { ensureAdmin } = require('../src/scripts/seedData');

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
      await initCounters();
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
      const deletedBefore = (await mongoose.model('Product').findById(p2._id)).sellingPrice;

      const res = await authed(request(app).post('/api/products/bulk-price')).send({ percent: 10 }).expect(200);
      assert.equal(res.body.data.updated, active.length);

      const after = (await authed(request(app).get('/api/products?limit=200')).expect(200)).body.data;
      for (const p of after) assert.equal(p.sellingPrice, Math.round(before[p._id] * 1.1 * 100) / 100);
      const p1Now = (await authed(request(app).get(`/api/products/${p1._id}`)).expect(200)).body.data;
      assert.equal(p1Now.sellingPrice, 1650);
      assert.equal(p1Now.priceHistory.at(-1).sellingPrice, 1650);
      assert.equal(p1Now.purchasePrice, 500);
      // Removed products and existing invoices are untouched.
      assert.equal((await mongoose.model('Product').findById(p2._id)).sellingPrice, deletedBefore);
      const inv = await authed(request(app).get(`/api/sales/${sale.invoiceNo}`)).expect(200);
      assert.equal(inv.body.data.items[0].rate, 1000);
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

    it('logout invalidates the token', async () => {
      await authed(request(app).post('/api/auth/logout')).expect(200);
      await authed(request(app).get('/api/auth/me')).expect(401);
    });
  });
}
