const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const { withTransaction } = require('../utils/transaction');
const { applyStockChange } = require('../services/stockService');
const { paginate, pageMeta, startOfDay, endOfDay, escapeRegex } = require('../utils/helpers');
const ApiError = require('../utils/ApiError');

exports.summary = async (_req, res) => {
  const [agg] = await Product.aggregate([
    { $match: { isDeleted: false } },
    {
      $group: {
        _id: null,
        products: { $sum: 1 },
        units: { $sum: '$quantity' },
        costValue: { $sum: { $multiply: ['$quantity', '$purchasePrice'] } },
        retailValue: { $sum: { $multiply: ['$quantity', '$sellingPrice'] } },
        outOfStock: { $sum: { $cond: [{ $eq: ['$quantity', 0] }, 1, 0] } },
        lowStock: {
          $sum: { $cond: [{ $and: [{ $gt: ['$quantity', 0] }, { $lte: ['$quantity', '$lowStockThreshold'] }] }, 1, 0] },
        },
      },
    },
  ]);
  res.json({
    success: true,
    data: agg || { products: 0, units: 0, costValue: 0, retailValue: 0, outOfStock: 0, lowStock: 0 },
  });
};

exports.lowStock = async (_req, res) => {
  const data = await Product.find({ isDeleted: false, $expr: { $lte: ['$quantity', '$lowStockThreshold'] } })
    .select('code name category size color quantity lowStockThreshold sellingPrice image')
    .sort({ quantity: 1, name: 1 })
    .limit(200);
  res.json({ success: true, data });
};

exports.movements = async (req, res) => {
  const { product, type, from, to, search } = req.query;
  const { page, limit, skip } = paginate(req.query, 25);
  const filter = {};
  if (product) filter.product = product;
  if (type) filter.type = type;
  if (search) {
    const rx = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ productName: rx }, { productCode: rx }, { reference: rx }];
  }
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = startOfDay(from);
    if (to) filter.createdAt.$lte = endOfDay(to);
  }
  const [data, total] = await Promise.all([
    StockMovement.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('performedBy', 'name'),
    StockMovement.countDocuments(filter),
  ]);
  res.json({ success: true, data, meta: pageMeta(total, page, limit) });
};

/** Add new inventory (purchase / delivery). Optionally updates the purchase price. */
exports.restock = async (req, res) => {
  const { quantity, purchasePrice, note } = req.body;
  const result = await withTransaction(async (session, onRollback) => {
    const out = await applyStockChange({
      productId: req.params.id,
      change: quantity,
      type: 'RESTOCK',
      note: note || 'Stock received',
      user: req.user,
      session,
      onRollback,
    });
    if (purchasePrice !== undefined && purchasePrice !== out.product.purchasePrice) {
      const previous = out.product.purchasePrice;
      out.product = await Product.findByIdAndUpdate(
        out.product._id,
        {
          $set: { purchasePrice },
          $push: {
            priceHistory: {
              purchasePrice,
              sellingPrice: out.product.sellingPrice,
              discount: out.product.discount,
              changedBy: req.user._id,
            },
          },
        },
        { new: true, session }
      );
      onRollback(() => Product.updateOne({ _id: out.product._id }, { $set: { purchasePrice: previous }, $pop: { priceHistory: 1 } }));
    }
    return out;
  });
  res.json({ success: true, data: result.product, movement: result.movement, message: `Added ${quantity} units to ${result.product.code}` });
};

/** Manual correction: damage, theft, recount, returns to supplier, etc. */
exports.adjust = async (req, res) => {
  const { direction, quantity, reason } = req.body;
  const change = direction === 'IN' ? quantity : -quantity;
  if (!reason) throw ApiError.badRequest('A reason is required for stock adjustments');
  const result = await withTransaction((session, onRollback) =>
    applyStockChange({
      productId: req.params.id,
      change,
      type: direction === 'IN' ? 'ADJUSTMENT_IN' : 'ADJUSTMENT_OUT',
      note: reason,
      user: req.user,
      session,
      onRollback,
    })
  );
  res.json({ success: true, data: result.product, movement: result.movement, message: 'Stock adjusted' });
};
