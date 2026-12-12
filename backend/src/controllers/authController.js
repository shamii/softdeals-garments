const User = require('../models/User');
const Shop = require('../models/Shop');
const ApiError = require('../utils/ApiError');
const { signToken } = require('../middleware/auth');
const { createShop, shopSummary, ensureDemoShop, DEMO_USERS } = require('../services/shopService');

const session = async (user, shop) => {
  if (shop === undefined) shop = user.shop ? await Shop.findById(user.shop) : null;
  return { success: true, token: signToken(user), user, shop: shopSummary(shop) };
};

exports.login = async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+password');
  // Same message for unknown email and wrong password (no account enumeration).
  if (!user || !user.isActive || !(await user.comparePassword(password))) {
    throw ApiError.unauthorized('Invalid email or password');
  }
  const shop = user.shop ? await Shop.findById(user.shop) : null;
  if (user.role !== 'superadmin' && !shop) throw ApiError.unauthorized('Your shop account was not found');
  if (shop && !shop.isActive) throw ApiError.forbidden('This shop account is suspended. Contact support.');
  user.lastLoginAt = new Date();
  await user.save();
  res.json(await session(user, shop));
};

/** New subscriber: creates the shop and its admin. The plan is paid for next. */
exports.signup = async (req, res) => {
  const { shop, user } = await createShop({ ...req.body, starterProducts: true });
  res.status(201).json(await session(user, shop));
};

/** One-click sign-in to the shared demo shop (sample data, no real shop's data). */
exports.demo = async (req, res) => {
  const shop = await ensureDemoShop();
  const user = await User.findOne({ email: DEMO_USERS[req.body.role].email });
  if (!user) throw ApiError.notFound('Demo account is not ready yet, try again');
  res.json(await session(user, shop));
};

exports.me = async (req, res) => {
  res.json({ success: true, user: req.user, shop: shopSummary(req.shop) });
};

exports.logout = async (req, res) => {
  // Bumping tokenVersion invalidates every token issued to this user.
  await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
  res.json({ success: true, message: 'Logged out' });
};

exports.changePassword = async (req, res) => {
  if (req.shop?.isDemo) throw ApiError.forbidden('Demo accounts cannot change the password');
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(currentPassword))) throw ApiError.badRequest('Current password is incorrect');
  user.password = newPassword;
  user.tokenVersion += 1;
  await user.save();
  res.json({ success: true, message: 'Password updated', token: signToken(user) });
};
