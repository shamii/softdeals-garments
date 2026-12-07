const Setting = require('../models/Setting');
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
  if (oldLogo && oldLogo !== settings.logo) removeUpload(oldLogo);
  res.json({ success: true, data: settings, message: 'Settings saved' });
};
