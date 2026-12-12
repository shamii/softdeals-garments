const mongoose = require('mongoose');
const { tenantPlugin } = require('../utils/tenant');

const PAYMENT_METHODS = ['CASH', 'UPI', 'CARD', 'OTHER'];

/**
 * Every line stores a snapshot of the product at the time of sale (name, code,
 * size, rate...). Later price edits or product removal never change an invoice.
 */
const saleItemSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    code: { type: String, required: true },
    name: { type: String, required: true },
    category: String,
    brand: String,
    size: String,
    color: String,
    rate: { type: Number, required: true, min: 0 }, // selling price at time of sale
    purchasePrice: { type: Number, required: true, min: 0 }, // cost, for profit reports
    quantity: { type: Number, required: true, min: 1 },
    discountType: { type: String, enum: ['percent', 'flat'], default: 'percent' },
    discountValue: { type: Number, default: 0, min: 0 },
    discountAmount: { type: Number, default: 0, min: 0 },
    gross: { type: Number, required: true, min: 0 }, // rate * quantity
    total: { type: Number, required: true, min: 0 }, // gross - discountAmount
  },
  { _id: false }
);

const auditSchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    byName: String,
    at: { type: Date, default: Date.now },
    note: String,
  },
  { _id: false }
);

const saleSchema = new mongoose.Schema(
  {
    invoiceNo: { type: String, required: true },
    items: { type: [saleItemSchema], validate: [(v) => v.length > 0, 'A sale needs at least one item'] },

    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', index: true },
    customerName: { type: String, default: '' },
    customerMobile: { type: String, default: '' },

    subtotal: { type: Number, required: true },
    itemDiscountTotal: { type: Number, default: 0 },
    overallDiscountType: { type: String, enum: ['percent', 'flat'], default: 'flat' },
    overallDiscountValue: { type: Number, default: 0 },
    overallDiscountAmount: { type: Number, default: 0 },
    taxableAmount: { type: Number, required: true },
    gstEnabled: { type: Boolean, default: false },
    gstRate: { type: Number, default: 0 },
    cgst: { type: Number, default: 0 },
    sgst: { type: Number, default: 0 },
    gstAmount: { type: Number, default: 0 },
    roundOff: { type: Number, default: 0 },
    grandTotal: { type: Number, required: true },
    totalQuantity: { type: Number, required: true },
    costTotal: { type: Number, default: 0 },

    paymentMethod: { type: String, enum: PAYMENT_METHODS, required: true },
    paymentReference: { type: String, trim: true, default: '' },
    amountReceived: { type: Number, default: 0 },
    changeReturned: { type: Number, default: 0 },

    loyaltyPointsEarned: { type: Number, default: 0 },
    notes: { type: String, trim: true, maxlength: 500, default: '' },

    status: { type: String, enum: ['COMPLETED', 'CANCELLED'], default: 'COMPLETED', index: true },
    cancelledAt: Date,
    cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    cancelReason: String,

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    createdByName: String,
    auditLog: { type: [auditSchema], default: [] },
  },
  { timestamps: true, versionKey: false }
);

saleSchema.index({ createdAt: -1 });
saleSchema.index({ status: 1, createdAt: -1 });

saleSchema.index({ shop: 1, invoiceNo: 1 }, { unique: true });
saleSchema.plugin(tenantPlugin);

module.exports = mongoose.model('Sale', saleSchema);
module.exports.PAYMENT_METHODS = PAYMENT_METHODS;
