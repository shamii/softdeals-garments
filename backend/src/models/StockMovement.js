const mongoose = require('mongoose');
const { tenantPlugin } = require('../utils/tenant');

const MOVEMENT_TYPES = ['INITIAL', 'RESTOCK', 'SALE', 'SALE_CANCEL', 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT'];

/** Append-only stock ledger. Every change to Product.quantity writes one entry. */
const stockMovementSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
    productCode: { type: String, required: true },
    productName: { type: String, required: true },
    type: { type: String, enum: MOVEMENT_TYPES, required: true, index: true },
    quantity: { type: Number, required: true }, // signed: +in / -out
    before: { type: Number, required: true },
    after: { type: Number, required: true },
    reference: { type: String, default: '' }, // e.g. invoice number
    sale: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale' },
    note: { type: String, trim: true, maxlength: 300, default: '' },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false }
);

stockMovementSchema.index({ createdAt: -1 });

stockMovementSchema.plugin(tenantPlugin);

module.exports = mongoose.model('StockMovement', stockMovementSchema);
module.exports.MOVEMENT_TYPES = MOVEMENT_TYPES;
