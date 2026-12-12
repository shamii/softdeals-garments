const mongoose = require('mongoose');

const AUDIENCES = ['all', 'active', 'grace', 'expired', 'pending', 'selected'];

/**
 * An offer from the platform owner to subscriber shops, e.g. "20% off the yearly plan".
 * Recipients are fixed when it is sent. Shown inside each recipient's app until it ends;
 * a discount is applied at checkout. Platform-level data: not scoped to a shop.
 */
const platformOfferSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 80 },
    message: { type: String, required: true, trim: true, maxlength: 600 },
    discountPercent: { type: Number, min: 0, max: 90, default: 0 },
    plans: [{ type: String, enum: ['monthly', 'quarterly', 'yearly'] }], // discount applies to these plans; empty = all
    audience: { type: String, enum: AUDIENCES, required: true },
    shops: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Shop' }], // recipients
    validUntil: { type: Date, required: true },
    endedAt: Date, // ended early by the owner
    createdBy: String,
  },
  { timestamps: true, versionKey: false }
);

platformOfferSchema.index({ shops: 1, validUntil: 1 });

platformOfferSchema.virtual('isLive').get(function isLive() {
  return !this.endedAt && this.validUntil > new Date();
});

/** Does this offer cut the price of `planId`? */
platformOfferSchema.methods.coversPlan = function coversPlan(planId) {
  return this.discountPercent > 0 && (!this.plans?.length || this.plans.includes(planId));
};

/** Offers a shop can see now. */
platformOfferSchema.statics.liveFor = function liveFor(shopId) {
  return this.find({ shops: shopId, endedAt: null, validUntil: { $gt: new Date() } }).sort({ createdAt: -1 });
};

const PlatformOffer = mongoose.model('PlatformOffer', platformOfferSchema);
module.exports = PlatformOffer;
module.exports.AUDIENCES = AUDIENCES;
