const jwt = require('jsonwebtoken');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { env } = require('../config/env');

const signToken = (user) =>
  jwt.sign({ sub: user._id.toString(), tv: user.tokenVersion, role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });

/** Requires a valid `Authorization: Bearer <jwt>` header. Sets req.user. */
async function protect(req, _res, next) {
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
    next();
  } catch (err) {
    next(err);
  }
}

const requireRole =
  (...roles) =>
  (req, _res, next) =>
    roles.includes(req.user?.role) ? next() : next(ApiError.forbidden());

module.exports = { protect, requireRole, signToken };
