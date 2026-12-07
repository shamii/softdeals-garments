const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    mobile: { type: String, required: true, unique: true, trim: true, match: [/^\d{10,15}$/, 'Invalid mobile number'] },
    email: { type: String, trim: true, lowercase: true, default: '' },
    address: { type: String, trim: true, maxlength: 300, default: '' },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    loyaltyPoints: { type: Number, default: 0, min: 0 },
    totalPurchases: { type: Number, default: 0, min: 0 }, // number of completed bills
    totalSpent: { type: Number, default: 0, min: 0 },
    lastPurchaseAt: Date,
    // Marketing consent: offers are sent on WhatsApp only to customers who agreed.
    whatsappOptIn: { type: Boolean, default: false },
    whatsappOptInAt: Date,
  },
  { timestamps: true, versionKey: false }
);

customerSchema.index({ name: 1 });

module.exports = mongoose.model('Customer', customerSchema);
