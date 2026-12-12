const { runAsShop, runUnscoped } = require('./tenant');

/**
 * Wraps an async route handler: forwards errors to next(), and runs the handler
 * scoped to the signed-in user's shop. (Re-entering the scope here matters:
 * middleware such as multer calls next() from stream callbacks, outside the
 * context that protect() opened.)
 */
const asyncHandler = (fn) => (req, res, next) => {
  const call = () => Promise.resolve(fn(req, res, next)).catch(next);
  if (req.shop) return runAsShop(req.shop._id, call);
  if (req.user?.role === 'superadmin') return runUnscoped(call);
  return call();
};

/** Round to 2 decimals without binary float drift (e.g. 1.005 -> 1.01). */
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

const escapeRegex = (s = '') => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const startOfDay = (d = new Date()) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
const endOfDay = (d = new Date()) => {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
};
const startOfMonth = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), 1);

/** Parse ?page=&limit= into safe values. */
const paginate = (query, defaultLimit = 20, maxLimit = 100) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(maxLimit, Math.max(1, parseInt(query.limit, 10) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
};

const pageMeta = (total, page, limit) => ({ total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) });

module.exports = { asyncHandler, round2, escapeRegex, startOfDay, endOfDay, startOfMonth, paginate, pageMeta };
