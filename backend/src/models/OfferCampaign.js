const mongoose = require('mongoose');
const { tenantPlugin } = require('../utils/tenant');

const AUDIENCES = ['all', 'top', 'inactive', 'loyal'];
const RECIPIENT_STATUS = ['pending', 'opened', 'sent', 'failed'];

// Recipients are a snapshot: who the offer was meant for when it was created.
const recipientSchema = new mongoose.Schema(
  {
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer' },
    name: String,
    mobile: String,
    status: { type: String, enum: RECIPIENT_STATUS, default: 'pending' },
    channel: { type: String, enum: ['link', 'api', null], default: null },
    sentAt: Date,
    error: String,
    waMessageId: String,
    // Provider delivery state for API sends: queued, sent, delivered, read, failed, undelivered.
    deliveryStatus: String,
  },
  { _id: true }
);

const offerCampaignSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 80 },
    message: { type: String, required: true, trim: true, maxlength: 900 },
    validTill: Date,
    audience: { type: String, enum: AUDIENCES, default: 'all' },
    criteria: { minSpent: Number, inactiveDays: Number, minPoints: Number },
    recipients: { type: [recipientSchema], default: [] },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, versionKey: false }
);

offerCampaignSchema.index({ createdAt: -1 });

offerCampaignSchema.plugin(tenantPlugin);

module.exports = mongoose.model('OfferCampaign', offerCampaignSchema);
module.exports.AUDIENCES = AUDIENCES;
