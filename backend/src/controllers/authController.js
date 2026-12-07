const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { signToken } = require('../middleware/auth');

exports.login = async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+password');
  // Same message for unknown email and wrong password (no account enumeration).
  if (!user || !user.isActive || !(await user.comparePassword(password))) {
    throw ApiError.unauthorized('Invalid email or password');
  }
  user.lastLoginAt = new Date();
  await user.save();
  res.json({ success: true, token: signToken(user), user });
};

exports.me = async (req, res) => {
  res.json({ success: true, user: req.user });
};

exports.logout = async (req, res) => {
  // Bumping tokenVersion invalidates every token issued to this user.
  await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
  res.json({ success: true, message: 'Logged out' });
};

exports.changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.comparePassword(currentPassword))) throw ApiError.badRequest('Current password is incorrect');
  user.password = newPassword;
  user.tokenVersion += 1;
  await user.save();
  res.json({ success: true, message: 'Password updated', token: signToken(user) });
};
