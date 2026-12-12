const Setting = require('../models/Setting');
const Shop = require('../models/Shop');
const { publicPath, removeUpload } = require('../middleware/upload');

exports.get = async (_req, res) => {
  res.json({ success: true, data: await Setting.current() });
};

exports.update = async (req, res) => {
  const settings = await Setting.current();
  const { removeLogo, ...fields } = req.body;
  const oldLogo = settings.logo;
  Object.assign(settings, fields);
  if (req.file) settings.logo = publicPath(req.file);
  else if (removeLogo) settings.logo = '';
  await settings.save();
  // Keep the subscriber record's name in step with the shop profile.
  if (fields.shopName && req.shop && fields.shopName !== req.shop.name) await Shop.updateOne({ _id: req.shop._id }, { $set: { name: fields.shopName } });
  if (oldLogo && oldLogo !== settings.logo) removeUpload(oldLogo);
  res.json({ success: true, data: settings, message: 'Settings saved' });
};
