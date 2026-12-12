const mongoose = require('mongoose');
const { tenantPlugin } = require('../utils/tenant');

/** Single document holding the shop profile and billing preferences. */
const settingSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'shop' },
    shopName: { type: String, trim: true, default: 'My Garment Shop' },
    tagline: { type: String, trim: true, default: 'Fashion for everyone' },
    address: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, default: '' },
    gstin: { type: String, trim: true, uppercase: true, default: '' },
    logo: { type: String, default: '' },

    gstEnabled: { type: Boolean, default: true },
    gstRate: { type: Number, min: 0, max: 28, default: 5 },
    invoicePrefix: { type: String, trim: true, uppercase: true, default: 'INV', maxlength: 8 },
    invoiceFooter: { type: String, trim: true, default: 'Thank you for shopping with us! Visit again.' },
    returnPolicy: { type: String, trim: true, default: 'Exchange within 7 days with bill. No cash refunds.' },
    defaultPrintFormat: { type: String, enum: ['thermal', 'a4'], default: 'thermal' },

    loyaltyEnabled: { type: Boolean, default: true },
    loyaltyAmountPerPoint: { type: Number, min: 1, default: 100 }, // earn 1 point per ₹100

    defaultLowStockThreshold: { type: Number, min: 0, default: 5 },

    // Country calling code added to 10-digit mobile numbers for WhatsApp.
    whatsappCountryCode: { type: String, trim: true, default: '91', match: /^\d{1,4}$/ },
  },
  { timestamps: true, versionKey: false }
);

settingSchema.statics.current = async function currentSettings(session = null) {
  return this.findOneAndUpdate(
    { key: 'shop' },
    { $setOnInsert: { key: 'shop' } },
    { new: true, upsert: true, setDefaultsOnInsert: true, session }
  );
};

settingSchema.index({ shop: 1, key: 1 }, { unique: true });
settingSchema.plugin(tenantPlugin);

module.exports = mongoose.model('Setting', settingSchema);
