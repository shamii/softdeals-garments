const { env } = require('../config/env');

/**
 * WhatsApp helpers for offer campaigns.
 *
 * Ways to send:
 *  - click-to-send: a wa.me link that opens WhatsApp with the message filled in;
 *    the shop presses Send. Free, needs no setup.
 *  - Twilio (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_WHATSAPP_FROM): sends
 *    automatically. TWILIO_WHATSAPP_FROM must be a WhatsApp-enabled sender (or the
 *    Twilio sandbox number). With TWILIO_CONTENT_SID set, an approved Content
 *    template is used with variables {{1}} name, {{2}} offer, {{3}} shop; without it
 *    the offer is sent as free text, which WhatsApp only delivers inside a 24-hour
 *    customer service window.
 *  - Meta WhatsApp Cloud API (WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID,
 *    WHATSAPP_TEMPLATE_NAME), same three template variables.
 */

/** Mobile number in international format, digits only (e.g. 919876543210). */
function toInternational(mobile, countryCode = '91') {
  const digits = String(mobile || '').replace(/\D/g, '');
  return digits.length === 10 ? `${countryCode}${digits}` : digits;
}

const formatDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** Fill {name}, {shop} and {valid_till} placeholders. */
function renderMessage(template, { name, shop, validTill }) {
  const firstName = String(name || '').trim().split(/\s+/)[0] || 'there';
  return String(template)
    .replace(/\{name\}/gi, firstName)
    .replace(/\{shop\}/gi, shop || '')
    .replace(/\{valid_till\}/gi, formatDate(validTill));
}

const clickToSendLink = (internationalNumber, text) => `https://wa.me/${internationalNumber}?text=${encodeURIComponent(text)}`;

const twilioConfigured = () => Boolean(env.twilio.accountSid && env.twilio.authToken && env.twilio.whatsappFrom);
const metaConfigured = () => Boolean(env.whatsapp.token && env.whatsapp.phoneNumberId && env.whatsapp.templateName);
/** 'twilio' | 'meta' | null */
const apiProvider = () => (twilioConfigured() ? 'twilio' : metaConfigured() ? 'meta' : null);
const apiConfigured = () => apiProvider() !== null;

// Template variables may not contain new lines, tabs or more than 4 spaces in a row.
const templateText = (s) => String(s).replace(/[\r\n\t]+/g, ' · ').replace(/ {4,}/g, '   ').trim().slice(0, 1000) || '-';

/* ---------------- Meta Cloud API ---------------- */

async function sendMeta({ to, name, message, shop }) {
  const { token, phoneNumberId, templateName, templateLang, apiVersion } = env.whatsapp;
  const res = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name: templateName,
        language: { code: templateLang },
        components: [{ type: 'body', parameters: [name, message, shop].map((text) => ({ type: 'text', text: templateText(text) })) }],
      },
    }),
    signal: AbortSignal.timeout(15000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error?.message || `WhatsApp API error ${res.status}`);
  return body?.messages?.[0]?.id || '';
}

/* ---------------- Twilio ---------------- */

// Plain-language hints for the Twilio errors a shop is most likely to hit.
const TWILIO_HINTS = {
  21211: 'Invalid customer mobile number',
  21608: 'Trial account: this number must be verified in Twilio first',
  21910: 'The From number is not a WhatsApp sender (check TWILIO_WHATSAPP_FROM)',
  63003: 'This mobile number is not on WhatsApp',
  63007: 'The From number is not registered as a WhatsApp sender in Twilio',
  63015: 'Twilio sandbox: the customer must first send the "join" code to the sandbox number',
  63016: 'Outside the 24-hour window: an approved template (TWILIO_CONTENT_SID) is needed',
  63024: 'Invalid message recipient',
  63032: 'Customer has opted out of marketing messages on WhatsApp',
  63049: 'Meta chose not to deliver this marketing message (per-user limit)',
};
const twilioError = (code, message) => (code ? `Twilio ${code}: ${TWILIO_HINTS[code] || message || 'error'}` : message || 'Twilio error');

const twilioAuth = () => `Basic ${Buffer.from(`${env.twilio.accountSid}:${env.twilio.authToken}`).toString('base64')}`;
const twilioBase = () => `https://api.twilio.com/2010-04-01/Accounts/${env.twilio.accountSid}`;
const waAddress = (num) => `whatsapp:+${String(num).replace(/^whatsapp:/, '').replace(/\D/g, '')}`;

async function sendTwilio({ to, name, message, shop }) {
  const params = new URLSearchParams({ From: waAddress(env.twilio.whatsappFrom), To: waAddress(to) });
  if (env.twilio.contentSid) {
    params.set('ContentSid', env.twilio.contentSid);
    params.set('ContentVariables', JSON.stringify({ 1: templateText(name), 2: templateText(message), 3: templateText(shop) }));
  } else {
    params.set('Body', String(message).slice(0, 1600));
  }
  const res = await fetch(`${twilioBase()}/Messages.json`, {
    method: 'POST',
    headers: { Authorization: twilioAuth(), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params,
    signal: AbortSignal.timeout(15000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(twilioError(body.code, body.message) || `Twilio error ${res.status}`);
  if (body.status === 'failed' || body.status === 'undelivered') throw new Error(twilioError(body.error_code, body.error_message));
  return body.sid || '';
}

/**
 * Twilio accepts a message first and reports WhatsApp failures later.
 * Returns { status, error } for a message SID, or null if it cannot be checked.
 */
async function messageStatus(sid) {
  if (apiProvider() !== 'twilio' || !/^(SM|MM)/.test(sid || '')) return null;
  const res = await fetch(`${twilioBase()}/Messages/${sid}.json`, { headers: { Authorization: twilioAuth() }, signal: AbortSignal.timeout(10000) });
  if (!res.ok) return null;
  const body = await res.json().catch(() => ({}));
  return { status: body.status, error: body.error_code ? twilioError(body.error_code, body.error_message) : null };
}

/** Send one offer through whichever API is configured. Returns the provider's message id. */
function sendOffer(args) {
  const provider = apiProvider();
  if (provider === 'twilio') return sendTwilio(args);
  if (provider === 'meta') return sendMeta(args);
  throw new Error('No WhatsApp API is configured');
}

module.exports = { toInternational, renderMessage, clickToSendLink, apiConfigured, apiProvider, sendOffer, messageStatus, formatDate };
