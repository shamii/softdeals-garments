const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

// Report boundaries ("today", "this month") use the shop's local time.
process.env.TZ = process.env.APP_TIMEZONE || process.env.TZ || 'Asia/Kolkata';

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  clientOrigins: (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  timezone: process.env.TZ,
  uploadDir: path.resolve(__dirname, '../..', process.env.UPLOAD_DIR || 'uploads'),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB) || 2,
  // Set on Vercel: images go to Vercel Blob instead of the local disk.
  blobToken: process.env.BLOB_READ_WRITE_TOKEN || '',
  // Optional WhatsApp Business Cloud API (automatic sending of offers).
  whatsapp: {
    token: process.env.WHATSAPP_TOKEN || '',
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
    templateName: process.env.WHATSAPP_TEMPLATE_NAME || '',
    templateLang: process.env.WHATSAPP_TEMPLATE_LANG || 'en',
    apiVersion: process.env.WHATSAPP_API_VERSION || 'v23.0',
  },
  // Twilio WhatsApp (takes priority over the Meta Cloud API when set).
  twilio: {
    accountSid: process.env.TWILIO_ACCOUNT_SID || '',
    authToken: process.env.TWILIO_AUTH_TOKEN || '',
    whatsappFrom: process.env.TWILIO_WHATSAPP_FROM || '',
    contentSid: process.env.TWILIO_CONTENT_SID || '',
  },
  // Razorpay subscription payments. Without keys, checkout runs in test mode
  // (payments are marked paid without charging): set the keys before going live.
  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID || '',
    keySecret: process.env.RAZORPAY_KEY_SECRET || '',
  },
  // Platform owner account (role superadmin), created on startup if missing.
  platformAdmin: {
    name: process.env.PLATFORM_ADMIN_NAME || 'Platform Owner',
    email: (process.env.PLATFORM_ADMIN_EMAIL || '').trim().toLowerCase(),
    password: process.env.PLATFORM_ADMIN_PASSWORD || '',
  },
  serveClient: process.env.SERVE_CLIENT === 'true',
  clientDist: path.resolve(__dirname, '../..', process.env.CLIENT_DIST || '../frontend/dist'),
};

function assertEnv() {
  const missing = [];
  if (!env.mongoUri) missing.push('MONGODB_URI');
  if (!env.jwtSecret) missing.push('JWT_SECRET');
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}. Copy .env.example to .env.`);
  }
  if (env.nodeEnv === 'production' && env.jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters in production.');
  }
}

module.exports = { env, assertEnv };
