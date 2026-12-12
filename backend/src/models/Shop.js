const mongoose = require('mongoose');

/** Subscription plans. Prices are in rupees; Razorpay takes paise. */
const PLANS = {
  monthly: { id: 'monthly', name: 'Monthly', months: 1, price: 499, note: 'Billed every month' },
  quarterly: { id: 'quarterly', name: 'Quarterly', months: 3, price: 1299, note: 'Save 13%', popular: true },
  yearly: { id: 'yearly', name: 'Yearly', months: 12, price: 4999, note: 'Save 17%' },
};

const paymentSchema = new mongoose.Schema(
  {
    plan: { type: String, enum: Object.keys(PLANS), required: true },
    amount: { type: Number, required: true }, // rupees
    currency: { type: String, default: 'INR' },
    orderId: { type: String, required: true },
    paymentId: String,
    mode: { type: String, enum: ['razorpay', 'test', 'manual'], required: true },
    status: { type: String, enum: ['created', 'paid', 'failed'], default: 'created' },
    periodStart: Date,
    periodEnd: Date,
    paidAt: Date,
  },
  { timestamps: true }
);

/** A subscriber: one garment shop. All shop data is scoped to it. */
const shopSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    ownerName: { type: String, trim: true, maxlength: 80 },
    email: { type: String, trim: true, lowercase: true },
    phone: { type: String, trim: true },
    city: { type: String, trim: true, maxlength: 60 },
    plan: { type: String, enum: Object.keys(PLANS), default: 'monthly' },
    currentPeriodEnd: Date, // the subscription is active until this moment
    isDemo: { type: Boolean, default: false },
    demoSeeded: { type: Boolean, default: false }, // demo shop: sample data fully created
    isActive: { type: Boolean, default: true }, // the platform owner can suspend a shop
    slug: { type: String, unique: true, sparse: true }, // fixed ids for built-in shops ('demo', 'default')
    payments: [paymentSchema],
  },
  { timestamps: true, versionKey: false }
);

shopSchema.virtual('status').get(function status() {
  if (!this.isActive) return 'suspended';
  if (!this.currentPeriodEnd) return 'pending';
  return this.currentPeriodEnd > new Date() ? 'active' : 'expired';
});

shopSchema.virtual('daysLeft').get(function daysLeft() {
  if (!this.currentPeriodEnd) return 0;
  return Math.max(0, Math.ceil((this.currentPeriodEnd - Date.now()) / 86400000));
});

shopSchema.set('toJSON', {
  virtuals: true,
  transform: (_doc, ret) => {
    delete ret.id;
    return ret;
  },
});

/** Add `months` to the later of now and the current period end. */
function extendPeriod(currentEnd, months) {
  const start = currentEnd && currentEnd > new Date() ? new Date(currentEnd) : new Date();
  const end = new Date(start);
  end.setMonth(end.getMonth() + months);
  return { start, end };
}

const Shop = mongoose.model('Shop', shopSchema);
module.exports = Shop;
module.exports.PLANS = PLANS;
module.exports.extendPeriod = extendPeriod;
