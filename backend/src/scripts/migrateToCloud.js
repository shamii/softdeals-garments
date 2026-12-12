/**
 * One-time copy of the local shop to the cloud (for the Vercel deployment):
 *   1. copies every collection from the local database to MongoDB Atlas
 *   2. uploads product images and the shop logo from backend/uploads to
 *      Vercel Blob, and points the copied records at the new URLs.
 * The local database and files are only read, never changed.
 *
 *   TARGET_MONGODB_URI="mongodb+srv://..." BLOB_READ_WRITE_TOKEN="vercel_blob_rw_..." npm run migrate:cloud
 *
 * Refuses to run if the target database already has products (use --force to
 * merge anyway; existing documents with the same _id are replaced).
 */
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { env } = require('../config/env');

const SOURCE = process.env.SOURCE_MONGODB_URI || env.mongoUri;
const TARGET = process.env.TARGET_MONGODB_URI;
const BLOB_TOKEN = process.env.BLOB_READ_WRITE_TOKEN;
const force = process.argv.includes('--force');

async function uploadFile(publicPath, put) {
  const file = path.join(env.uploadDir, path.basename(publicPath));
  if (!fs.existsSync(file)) return null;
  const type = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' }[path.extname(file).toLowerCase()];
  const blob = await put(`uploads/${path.basename(file)}`, fs.readFileSync(file), { access: 'public', contentType: type, token: BLOB_TOKEN, addRandomSuffix: true });
  return blob.url;
}

(async () => {
  if (!SOURCE || !TARGET) throw new Error('Set TARGET_MONGODB_URI (Atlas). The source defaults to MONGODB_URI from backend/.env.');
  if (!BLOB_TOKEN) throw new Error('Set BLOB_READ_WRITE_TOKEN (from the Vercel Blob store) so images can be uploaded.');
  if (SOURCE === TARGET) throw new Error('Source and target databases are the same.');

  const src = await mongoose.createConnection(SOURCE, { serverSelectionTimeoutMS: 10000 }).asPromise();
  const dst = await mongoose.createConnection(TARGET, { serverSelectionTimeoutMS: 15000 }).asPromise();
  console.log(`[migrate] ${src.name} (local) -> ${dst.name} (cloud)`);

  if (!force && (await dst.db.collection('products').countDocuments()) > 0) {
    throw new Error('Target database already has products. Re-run with --force to merge.');
  }

  // 1. Copy collections.
  for (const { name } of await src.db.listCollections({ type: 'collection' }).toArray()) {
    if (name.startsWith('system.')) continue;
    const docs = await src.db.collection(name).find().toArray();
    if (docs.length) {
      await dst.db.collection(name).bulkWrite(docs.map((d) => ({ replaceOne: { filter: { _id: d._id }, replacement: d, upsert: true } })));
    }
    console.log(`[migrate] ${name}: ${docs.length}`);
  }

  // 2. Indexes (unique product codes, invoice numbers, emails, mobiles ...).
  const models = ['Counter', 'Customer', 'OfferCampaign', 'PlatformOffer', 'Product', 'Sale', 'Setting', 'Shop', 'StockMovement', 'User'];
  for (const m of models) {
    require(`../models/${m}`); // registers the model and its schema
    await dst.model(m, mongoose.model(m).schema).createIndexes();
  }
  console.log('[migrate] indexes created');

  // 3. Images -> Vercel Blob.
  const { put } = require('@vercel/blob');
  let moved = 0;
  let missing = 0;
  const products = await dst.db.collection('products').find({ image: /^\/uploads\// }).toArray();
  for (const p of products) {
    const url = await uploadFile(p.image, put);
    if (!url) {
      missing++;
      continue;
    }
    await dst.db.collection('products').updateOne({ _id: p._id }, { $set: { image: url } });
    moved++;
  }
  const settings = await dst.db.collection('settings').find({ logo: /^\/uploads\// }).toArray();
  for (const s of settings) {
    const url = await uploadFile(s.logo, put);
    if (url) {
      await dst.db.collection('settings').updateOne({ _id: s._id }, { $set: { logo: url } });
      moved++;
    } else missing++;
  }
  console.log(`[migrate] images uploaded: ${moved}${missing ? `, missing on disk: ${missing}` : ''}`);

  await src.close();
  await dst.close();
  console.log('[migrate] done');
})().catch(async (err) => {
  console.error('[migrate] failed:', err.message);
  process.exitCode = 1;
  await mongoose.disconnect().catch(() => {});
});
