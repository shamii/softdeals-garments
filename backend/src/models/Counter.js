const mongoose = require('mongoose');
const { currentShop } = require('../utils/tenant');

/**
 * Atomic sequence generator for product codes and invoice numbers.
 * Each shop has its own sequences: `_id` is `<shopId>:<name>`.
 */
const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, required: true, default: 0 },
});

const Counter = mongoose.model('Counter', counterSchema);

// The first product of every shop gets code P5425.
const PRODUCT_CODE_START = 5424;
const STARTS = { product: PRODUCT_CODE_START };

const counterId = (shopId, name) => `${shopId}:${name}`;

/** Create a shop's counters at their starting values (idempotent). */
async function initCounters(shopId) {
  if (!shopId) return;
  for (const [name, start] of Object.entries(STARTS)) {
    await Counter.updateOne({ _id: counterId(shopId, name) }, { $setOnInsert: { seq: start } }, { upsert: true });
  }
}

async function nextSequence(name, session = null) {
  const shop = currentShop();
  if (!shop) throw new Error('[tenant] nextSequence used outside a shop context');
  const _id = counterId(shop, name);
  if (STARTS[name] !== undefined) await Counter.updateOne({ _id }, { $setOnInsert: { seq: STARTS[name] } }, { upsert: true, session });
  const doc = await Counter.findOneAndUpdate({ _id }, { $inc: { seq: 1 } }, { new: true, upsert: true, session });
  return doc.seq;
}

/** Reserve `n` numbers at once; returns the last one (the block is last-n+1 .. last). */
async function reserveSequence(name, n) {
  const shop = currentShop();
  if (!shop) throw new Error('[tenant] reserveSequence used outside a shop context');
  const _id = counterId(shop, name);
  if (STARTS[name] !== undefined) await Counter.updateOne({ _id }, { $setOnInsert: { seq: STARTS[name] } }, { upsert: true });
  const doc = await Counter.findOneAndUpdate({ _id }, { $inc: { seq: n } }, { new: true, upsert: true });
  return doc.seq;
}

module.exports = { Counter, initCounters, nextSequence, reserveSequence, counterId, PRODUCT_CODE_START };
