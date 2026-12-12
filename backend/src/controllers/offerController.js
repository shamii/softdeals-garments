const Customer = require('../models/Customer');
const Setting = require('../models/Setting');
const OfferCampaign = require('../models/OfferCampaign');
const ApiError = require('../utils/ApiError');
const { toInternational, renderMessage, clickToSendLink, apiConfigured, apiProvider, sendOffer, messageStatus } = require('../services/whatsapp');

const FINAL_DELIVERY = ['delivered', 'read', 'failed', 'undelivered'];

/** Pull late delivery results (e.g. WhatsApp rejections) from Twilio for recent API sends. */
async function syncDelivery(campaign) {
  const cutoff = Date.now() - 7 * DAY;
  const toCheck = campaign.recipients
    .filter((r) => r.channel === 'api' && r.waMessageId && r.status === 'sent' && !FINAL_DELIVERY.includes(r.deliveryStatus) && r.sentAt?.getTime() > cutoff)
    .slice(0, 25);
  if (!toCheck.length) return;
  const results = await Promise.all(toCheck.map((r) => messageStatus(r.waMessageId).catch(() => null)));
  let changed = false;
  toCheck.forEach((r, i) => {
    const s = results[i];
    if (!s?.status || s.status === r.deliveryStatus) return;
    r.deliveryStatus = s.status;
    if (s.status === 'failed' || s.status === 'undelivered') Object.assign(r, { status: 'failed', error: s.error || `WhatsApp message ${s.status}` });
    changed = true;
  });
  if (changed) await campaign.save();
}

const DAY = 24 * 60 * 60 * 1000;
// Recipients sent per API call: keeps each request well inside serverless time limits.
const API_BATCH = 25;

/** Opted-in customers matching an audience. */
function audienceFilter({ audience = 'all', minSpent, inactiveDays, minPoints }) {
  const filter = { whatsappOptIn: true };
  if (audience === 'top') filter.totalSpent = { $gte: minSpent ?? 5000 };
  if (audience === 'inactive') filter.lastPurchaseAt = { $lt: new Date(Date.now() - (inactiveDays ?? 30) * DAY) };
  if (audience === 'loyal') filter.loyaltyPoints = { $gte: minPoints ?? 100 };
  return filter;
}

async function withLinks(campaign) {
  const settings = await Setting.current();
  const obj = campaign.toObject ? campaign.toObject() : campaign;
  obj.recipients = obj.recipients.map((r) => {
    const text = renderMessage(obj.message, { name: r.name, shop: settings.shopName, validTill: obj.validTill });
    return { ...r, text, link: clickToSendLink(toInternational(r.mobile, settings.whatsappCountryCode), text) };
  });
  obj.counts = obj.recipients.reduce((c, r) => ({ ...c, [r.status]: (c[r.status] || 0) + 1 }), { pending: 0, opened: 0, sent: 0, failed: 0 });
  return obj;
}

exports.config = async (_req, res) => {
  const [optedIn, total] = await Promise.all([Customer.countDocuments({ whatsappOptIn: true }), Customer.countDocuments()]);
  res.json({ success: true, data: { apiEnabled: apiConfigured(), provider: apiProvider(), optedIn, totalCustomers: total } });
};

exports.audience = async (req, res) => {
  const filter = audienceFilter(req.query);
  const [count, sample] = await Promise.all([Customer.countDocuments(filter), Customer.find(filter).select('name mobile totalSpent loyaltyPoints lastPurchaseAt').sort({ totalSpent: -1 }).limit(8)]);
  res.json({ success: true, data: { count, sample } });
};

exports.list = async (_req, res) => {
  const campaigns = await OfferCampaign.find().sort({ createdAt: -1 }).limit(100).populate('createdBy', 'name').lean();
  const data = campaigns.map(({ recipients, ...c }) => ({
    ...c,
    total: recipients.length,
    sent: recipients.filter((r) => r.status === 'sent').length,
    failed: recipients.filter((r) => r.status === 'failed').length,
  }));
  res.json({ success: true, data });
};

exports.get = async (req, res) => {
  const campaign = await OfferCampaign.findById(req.params.id).populate('createdBy', 'name');
  if (!campaign) throw ApiError.notFound('Offer not found');
  if (apiProvider() === 'twilio') await syncDelivery(campaign).catch(() => {});
  res.json({ success: true, data: await withLinks(campaign), apiEnabled: apiConfigured(), provider: apiProvider() });
};

exports.create = async (req, res) => {
  const { title, message, validTill, audience, minSpent, inactiveDays, minPoints } = req.body;
  const customers = await Customer.find(audienceFilter(req.body)).select('name mobile').sort({ totalSpent: -1 }).limit(5000).lean();
  if (!customers.length) throw ApiError.badRequest('No customers match this audience. Only customers who agreed to WhatsApp offers are included.');
  const campaign = await OfferCampaign.create({
    title,
    message,
    validTill: validTill ? new Date(`${validTill}T23:59:59`) : undefined,
    audience,
    criteria: { minSpent, inactiveDays, minPoints },
    recipients: customers.map((c) => ({ customer: c._id, name: c.name, mobile: c.mobile })),
    createdBy: req.user._id,
  });
  res.status(201).json({ success: true, data: await withLinks(campaign), message: `Offer ready for ${customers.length} customer${customers.length === 1 ? '' : 's'}` });
};

/** Click-to-send progress: mark one recipient opened / sent / pending. */
exports.mark = async (req, res) => {
  const { status } = req.body;
  const campaign = await OfferCampaign.findOneAndUpdate(
    { _id: req.params.id, 'recipients._id': req.params.rid },
    { $set: { 'recipients.$.status': status, 'recipients.$.channel': status === 'pending' ? null : 'link', 'recipients.$.sentAt': status === 'sent' ? new Date() : null, 'recipients.$.error': null } },
    { new: true }
  );
  if (!campaign) throw ApiError.notFound('Recipient not found');
  const r = campaign.recipients.id(req.params.rid);
  res.json({ success: true, data: { _id: r._id, status: r.status, sentAt: r.sentAt } });
};

/** Automatic sending through the WhatsApp Business Cloud API, one batch per call. */
exports.sendApi = async (req, res) => {
  if (req.shop?.isDemo) throw ApiError.forbidden('The demo shop cannot send real WhatsApp messages. Use click-to-send instead.');
  if (!apiConfigured()) throw ApiError.badRequest('Automatic WhatsApp sending is not set up. Add the Twilio (TWILIO_*) or WhatsApp Cloud API (WHATSAPP_*) settings.');
  const campaign = await OfferCampaign.findById(req.params.id);
  if (!campaign) throw ApiError.notFound('Offer not found');
  const settings = await Setting.current();
  const { retryFailed = false, recipientId } = req.body || {};
  let queue;
  if (recipientId) {
    const one = campaign.recipients.id(recipientId);
    if (!one) throw ApiError.notFound('Recipient not found');
    if (one.status === 'sent') throw ApiError.badRequest(`${one.name} has already been sent this offer`);
    queue = [one];
  } else {
    queue = campaign.recipients.filter((r) => r.status === 'pending' || r.status === 'opened' || (retryFailed && r.status === 'failed')).slice(0, API_BATCH);
  }

  let sent = 0;
  let failed = 0;
  for (const r of queue) {
    try {
      r.waMessageId = await sendOffer({
        to: toInternational(r.mobile, settings.whatsappCountryCode),
        name: String(r.name || '').split(/\s+/)[0],
        message: renderMessage(campaign.message, { name: r.name, shop: settings.shopName, validTill: campaign.validTill }),
        shop: settings.shopName,
      });
      Object.assign(r, { status: 'sent', channel: 'api', sentAt: new Date(), error: undefined, deliveryStatus: 'queued' });
      sent++;
    } catch (err) {
      Object.assign(r, { status: 'failed', channel: 'api', error: err.message.slice(0, 300) });
      failed++;
    }
  }
  await campaign.save();
  const remaining = campaign.recipients.filter((r) => r.status === 'pending' || r.status === 'opened').length;
  const errors = queue.filter((r) => r.status === 'failed').map((r) => ({ _id: r._id, name: r.name, error: r.error }));
  res.json({ success: true, data: { sent, failed, remaining, errors }, message: `Sent ${sent}${failed ? `, ${failed} failed` : ''}${remaining ? `, ${remaining} left` : ''}` });
};

exports.remove = async (req, res) => {
  const campaign = await OfferCampaign.findByIdAndDelete(req.params.id);
  if (!campaign) throw ApiError.notFound('Offer not found');
  res.json({ success: true, message: 'Offer deleted' });
};
