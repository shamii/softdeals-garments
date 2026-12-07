const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const ApiError = require('../utils/ApiError');
const { env } = require('../config/env');

/**
 * Image storage has two modes:
 *  - disk (default, local dev and single-server hosting): files go to UPLOAD_DIR
 *    and are served from /uploads/<name>.
 *  - Vercel Blob (when BLOB_READ_WRITE_TOKEN is set, e.g. on Vercel, whose
 *    filesystem is not persistent): files go to Blob storage and the full
 *    https URL is stored instead.
 */
const useBlob = Boolean(env.blobToken);

if (!useBlob) {
  try {
    fs.mkdirSync(env.uploadDir, { recursive: true });
  } catch (err) {
    // Read-only filesystem (e.g. Vercel before a Blob store is connected):
    // the API still runs; only image uploads fail until storage is set up.
    console.warn(`[upload] cannot create ${env.uploadDir} (${err.code}); image uploads are disabled until BLOB_READ_WRITE_TOKEN is set`);
  }
}

const ALLOWED = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
const newName = (file) => `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ALLOWED[file.mimetype]}`;

const storage = useBlob
  ? multer.memoryStorage()
  : multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, env.uploadDir),
      filename: (_req, file, cb) => cb(null, newName(file)),
    });

const multerUpload = multer({
  storage,
  limits: { fileSize: env.maxUploadMb * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) =>
    ALLOWED[file.mimetype] ? cb(null, true) : cb(ApiError.badRequest('Only JPG, PNG, WEBP or GIF images are allowed')),
});

/** After multer has the file in memory, push it to Vercel Blob and remember its URL. */
async function toBlob(req, _res, next) {
  if (!req.file) return next();
  try {
    const { put } = require('@vercel/blob');
    const blob = await put(`uploads/${newName(req.file)}`, req.file.buffer, { access: 'public', contentType: req.file.mimetype, token: env.blobToken });
    req.file.url = blob.url;
    req.file.buffer = undefined;
    next();
  } catch (err) {
    next(err);
  }
}

// Same interface as multer: upload.single('field') returns route middleware.
const upload = {
  single: (field) => (useBlob ? [multerUpload.single(field), toBlob] : multerUpload.single(field)),
};

const publicPath = (file) => (!file ? undefined : file.url || `/uploads/${file.filename}`);

const isBlobUrl = (url) => /^https:\/\/[^/]+\.blob\.vercel-storage\.com\//.test(url);

/** Delete a previously uploaded file (ignores missing files and foreign paths). */
function removeUpload(publicUrl) {
  if (!publicUrl) return;
  if (isBlobUrl(publicUrl)) {
    if (!useBlob) return;
    require('@vercel/blob').del(publicUrl, { token: env.blobToken }).catch(() => {});
    return;
  }
  if (!publicUrl.startsWith('/uploads/')) return;
  const filePath = path.join(env.uploadDir, path.basename(publicUrl));
  fs.promises.unlink(filePath).catch(() => {});
}

module.exports = { upload, publicPath, removeUpload, isBlobUrl };
