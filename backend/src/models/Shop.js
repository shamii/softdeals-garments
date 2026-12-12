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
    listPrice: Number, // plan price before an offer discount
    offer: { type: mongoose.Schema.Types.ObjectId, ref: 'PlatformOffer' },
    periodStart: Date,
    periodEnd: Date,
    paidAt: Date,
  },
  { timestamps: true }
);

const activitySchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['grace', 'grace_removed', 'extend', 'suspend', 'reactivate'], required: true },
    note: { type: String, maxlength: 240 },
    by: String, // platform owner's name
    at: { type: Date, default: Date.now },
  },
  { _id: false }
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
    suspendReason: { type: String, trim: true, maxlength: 200 },
    graceUntil: Date, // free extra days given by the platform owner after the plan ends
    activity: [activitySchema], // what the platform owner did to this shop
    slug: { type: String, unique: true, sparse: true }, // fixed ids for built-in shops ('demo', 'default')
    payments: [paymentSchema],
  },
  { timestamps: true, versionKey: false }
);

const later = (a, b) => (!a ? b : !b ? a : a > b ? a : b);

/** active: paid period running · grace: owner-given extra days · pending: never paid · expired · suspended */
shopSchema.virtual('status').get(function status() {
  const now = new Date();
  if (!this.isActive) return 'suspended';
  if (this.currentPeriodEnd > now) return 'active';
  if (this.graceUntil > now) return 'grace';
  return this.currentPeriodEnd ? 'expired' : 'pending';
});

/** The shop can be used until this moment: the paid period or the grace, whichever is later. */
shopSchema.virtual('accessUntil').get(function accessUntil() {
  return later(this.currentPeriodEnd, this.graceUntil) || null;
});

shopSchema.virtual('daysLeft').get(function daysLeft() {
  const until = this.accessUntil;
  if (!until) return 0;
  return Math.max(0, Math.ceil((until - Date.now()) / 86400000));
});

/** Statuses whose users may work in the shop. */
const CAN_USE = ['active', 'grace'];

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
module.exports.CAN_USE = CAN_USE;
module.exports.suspendedMessage = (shop) => `This shop account is suspended${shop.suspendReason ? `: ${shop.suspendReason}` : ''}. Contact support.`;
