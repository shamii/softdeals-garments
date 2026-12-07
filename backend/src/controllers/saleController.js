const mongoose = require('mongoose');
const Sale = require('../models/Sale');
const ApiError = require('../utils/ApiError');
const { createSale, cancelSale } = require('../services/saleService');
const { escapeRegex, paginate, pageMeta, startOfDay, endOfDay } = require('../utils/helpers');

exports.create = async (req, res) => {
  const sale = await createSale(req.body, req.user);
  res.status(201).json({ success: true, data: sale, message: `Invoice ${sale.invoiceNo} saved` });
};

exports.list = async (req, res) => {
  const { search, from, to, status, paymentMethod, customer } = req.query;
  const { page, limit, skip } = paginate(req.query, 20);

  const filter = {};
  if (status) filter.status = status;
  if (paymentMethod) filter.paymentMethod = paymentMethod;
  if (customer) filter.customer = customer;
  if (search) {
    const rx = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ invoiceNo: rx }, { customerName: rx }, { customerMobile: rx }, { 'items.code': rx }];
  }
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = startOfDay(from);
    if (to) filter.createdAt.$lte = endOfDay(to);
  }

  const [data, total, totals] = await Promise.all([
    Sale.find(filter).select('-auditLog').sort({ createdAt: -1 }).skip(skip).limit(limit),
    Sale.countDocuments(filter),
    Sale.aggregate([
      { $match: { ...filter, status: filter.status || 'COMPLETED' } },
      { $group: { _id: null, revenue: { $sum: '$grandTotal' }, count: { $sum: 1 } } },
    ]),
  ]);
  res.json({ success: true, data, meta: { ...pageMeta(total, page, limit), revenue: totals[0]?.revenue || 0, completed: totals[0]?.count || 0 } });
};

/** Accepts either the Mongo id or the invoice number. */
exports.get = async (req, res) => {
  const { id } = req.params;
  const query = mongoose.isValidObjectId(id) ? { _id: id } : { invoiceNo: id.toUpperCase() };
  const sale = await Sale.findOne(query).populate('customer', 'name mobile loyaltyPoints');
  if (!sale) throw ApiError.notFound('Invoice not found');
  res.json({ success: true, data: sale });
};

exports.cancel = async (req, res) => {
  const sale = await cancelSale(req.params.id, req.body.reason, req.user);
  res.json({ success: true, data: sale, message: `Invoice ${sale.invoiceNo} cancelled and stock restored` });
};
