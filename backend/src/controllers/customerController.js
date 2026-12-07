const Customer = require('../models/Customer');
const Sale = require('../models/Sale');
const ApiError = require('../utils/ApiError');
const { escapeRegex, paginate, pageMeta } = require('../utils/helpers');

exports.list = async (req, res) => {
  const { search, sort } = req.query;
  const { page, limit, skip } = paginate(req.query, 20);
  const filter = {};
  if (search) {
    const rx = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ name: rx }, { mobile: rx }, { email: rx }];
  }
  const sortBy = { spent: { totalSpent: -1 }, recent: { lastPurchaseAt: -1 }, name: { name: 1 } }[sort] || { createdAt: -1 };
  const [data, total] = await Promise.all([
    Customer.find(filter).sort(sortBy).skip(skip).limit(limit),
    Customer.countDocuments(filter),
  ]);
  res.json({ success: true, data, meta: pageMeta(total, page, limit) });
};

exports.findByMobile = async (req, res) => {
  const customer = await Customer.findOne({ mobile: req.params.mobile });
  res.json({ success: true, data: customer });
};

exports.get = async (req, res) => {
  const customer = await Customer.findById(req.params.id);
  if (!customer) throw ApiError.notFound('Customer not found');
  const purchases = await Sale.find({ customer: customer._id })
    .select('invoiceNo grandTotal totalQuantity paymentMethod status createdAt items.name items.quantity')
    .sort({ createdAt: -1 })
    .limit(100);
  res.json({ success: true, data: customer, purchases });
};

const withConsentTime = (body, current) =>
  body.whatsappOptIn === true && !current?.whatsappOptIn ? { ...body, whatsappOptInAt: new Date() } : body.whatsappOptIn === false ? { ...body, whatsappOptInAt: null } : body;

exports.create = async (req, res) => {
  const customer = await Customer.create(withConsentTime(req.body));
  res.status(201).json({ success: true, data: customer, message: 'Customer added' });
};

exports.update = async (req, res) => {
  const current = await Customer.findById(req.params.id);
  if (!current) throw ApiError.notFound('Customer not found');
  const customer = await Customer.findByIdAndUpdate(req.params.id, withConsentTime(req.body, current), { new: true, runValidators: true });
  res.json({ success: true, data: customer, message: 'Customer updated' });
};

exports.remove = async (req, res) => {
  const hasSales = await Sale.exists({ customer: req.params.id });
  if (hasSales) throw ApiError.conflict('This customer has purchase history and cannot be deleted');
  const customer = await Customer.findByIdAndDelete(req.params.id);
  if (!customer) throw ApiError.notFound('Customer not found');
  res.json({ success: true, message: 'Customer deleted' });
};
