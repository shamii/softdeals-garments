const mongoose = require('mongoose');

/** Atomic sequence generator for product codes and invoice numbers. */
const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, required: true, default: 0 },
});

const Counter = mongoose.model('Counter', counterSchema);

// The first product gets code P5425.
const PRODUCT_CODE_START = 5424;

async function initCounters() {
  await Counter.updateOne(
    { _id: 'product' },
    { $setOnInsert: { seq: PRODUCT_CODE_START } },
    { upsert: true }
  );
}

async function nextSequence(name, session = null) {
  const doc = await Counter.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { new: true, upsert: true, session }
  );
  return doc.seq;
}

module.exports = { Counter, initCounters, nextSequence, PRODUCT_CODE_START };
