const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Shop = require('../models/Shop');
const ApiError = require('../utils/ApiError');
const { runAsShop, runUnscoped } = require('../utils/tenant');
const { env } = require('../config/env');

const signToken = (user) =>
  jwt.sign({ sub: user._id.toString(), tv: user.tokenVersion, role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });

/**
 * Requires a valid `Authorization: Bearer <jwt>` header. Sets req.user and
 * req.shop, and runs the rest of the request scoped to the user's shop, so
 * every query only sees that shop's data.
 */
async function protect(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) throw ApiError.unauthorized();

    let payload;
    try {
      payload = jwt.verify(token, env.jwtSecret);
    } catch (e) {
      throw ApiError.unauthorized(e.name === 'TokenExpiredError' ? 'Session expired, please log in again' : 'Invalid token');
    }

    const user = await User.findById(payload.sub);
    if (!user || !user.isActive) throw ApiError.unauthorized('Account not found or disabled');
    if (user.tokenVersion !== payload.tv) throw ApiError.unauthorized('Session ended, please log in again');
    req.user = user;

    if (user.role === 'superadmin') return runUnscoped(() => next());

    const shop = user.shop && (await Shop.findById(user.shop));
    if (!shop) throw ApiError.unauthorized('Your shop account was not found');
    if (!shop.isActive) throw ApiError.forbidden('This shop account is suspended. Contact support.');
    req.shop = shop;
    runAsShop(shop._id, () => next());
  } catch (err) {
    next(err);
  }
}

const requireRole =
  (...roles) =>
  (req, _res, next) =>
    roles.includes(req.user?.role) ? next() : next(ApiError.forbidden());

/** Shop data routes need an active (paid, unexpired) subscription. */
function requireSubscription(req, _res, next) {
  if (!req.shop) return next(ApiError.forbidden('This account has no shop'));
  if (req.shop.status !== 'active') {
    return next(new ApiError(402, req.shop.status === 'pending' ? 'Choose a plan and complete payment to start using your shop.' : 'Your subscription has expired. Renew your plan to continue.', undefined, 'SUBSCRIPTION_REQUIRED'));
  }
  next();
}

module.exports = { protect, requireRole, requireSubscription, signToken };
