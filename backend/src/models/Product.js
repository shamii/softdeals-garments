const mongoose = require('mongoose');
const { tenantPlugin } = require('../utils/tenant');

const SIZES = ['S', 'M', 'L', 'XL', 'XXL', 'Free Size'];

const priceHistorySchema = new mongoose.Schema(
  {
    purchasePrice: Number,
    sellingPrice: Number,
    discount: Number,
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    // Auto-generated (P5425, P5426, ...). Unique, never edited, never reused.
    code: { type: String, required: true, uppercase: true, trim: true, immutable: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, required: true, trim: true, maxlength: 60 },
    brand: { type: String, trim: true, maxlength: 60, default: '' },
    size: { type: String, enum: SIZES, required: true },
    color: { type: String, trim: true, maxlength: 40, default: '' },
    purchasePrice: { type: Number, required: true, min: 0 },
    sellingPrice: { type: Number, required: true, min: 0 },
    // Default discount in percent, pre-filled in the POS.
    discount: { type: Number, min: 0, max: 100, default: 0 },
    quantity: {
      type: Number,
      min: [0, 'Stock cannot be negative'],
      default: 0,
      validate: { validator: Number.isInteger, message: 'Quantity must be a whole number' },
    },
    lowStockThreshold: { type: Number, min: 0, default: 5 },
    image: { type: String, default: '' },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    priceHistory: { type: [priceHistorySchema], default: [] },

    // Soft delete: removed products disappear from listings and the POS, but
    // stay in the database so past invoices and stock history stay intact.
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: Date,
    deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

productSchema.index({ name: 1 });
productSchema.index({ category: 1, isDeleted: 1 });

productSchema.virtual('isLowStock').get(function isLowStock() {
  return this.quantity <= this.lowStockThreshold;
});

productSchema.set('toJSON', { virtuals: true, versionKey: false });

productSchema.index({ shop: 1, code: 1 }, { unique: true });
productSchema.plugin(tenantPlugin);

module.exports = mongoose.model('Product', productSchema);
module.exports.SIZES = SIZES;
