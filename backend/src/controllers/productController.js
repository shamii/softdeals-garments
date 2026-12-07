const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const ApiError = require('../utils/ApiError');
const { escapeRegex, paginate, pageMeta } = require('../utils/helpers');
const { createProduct } = require('../services/productService');
const { publicPath, removeUpload } = require('../middleware/upload');

const SORTS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  name: { name: 1 },
  code: { code: 1 },
  price_asc: { sellingPrice: 1 },
  price_desc: { sellingPrice: -1 },
  stock_asc: { quantity: 1 },
  stock_desc: { quantity: -1 },
};

exports.list = async (req, res) => {
  const { search, category, size, stock, sort } = req.query;
  const { page, limit, skip } = paginate(req.query, 20, 200);

  const filter = { isDeleted: false };
  if (search) {
    const rx = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ name: rx }, { code: rx }, { brand: rx }, { color: rx }];
  }
  if (category) filter.category = category;
  if (size) filter.size = size;
  if (stock === 'out') filter.quantity = 0;
  if (stock === 'low') filter.$expr = { $and: [{ $gt: ['$quantity', 0] }, { $lte: ['$quantity', '$lowStockThreshold'] }] };
  if (stock === 'in') filter.quantity = { $gt: 0 };

  const [items, total] = await Promise.all([
    Product.find(filter).select('-priceHistory').sort(SORTS[sort] || SORTS.newest).skip(skip).limit(limit),
    Product.countDocuments(filter),
  ]);
  res.json({ success: true, data: items, meta: pageMeta(total, page, limit) });
};

/** Fast lookup for the POS: exact code match first, then name/code prefix matches. */
exports.lookup = async (req, res) => {
  const q = (req.query.q || '').trim();
  if (!q) return res.json({ success: true, data: [] });
  const exact = await Product.findOne({ code: q.toUpperCase(), isDeleted: false }).select('-priceHistory');
  const rx = new RegExp(escapeRegex(q), 'i');
  const others = await Product.find({ isDeleted: false, $or: [{ name: rx }, { code: rx }, { brand: rx }], ...(exact && { _id: { $ne: exact._id } }) })
    .select('-priceHistory')
    .sort({ quantity: -1, name: 1 })
    .limit(15);
  res.json({ success: true, data: exact ? [exact, ...others] : others });
};

exports.categories = async (_req, res) => {
  const data = await Product.distinct('category', { isDeleted: false });
  res.json({ success: true, data: data.sort((a, b) => a.localeCompare(b)) });
};

exports.get = async (req, res) => {
  const product = await Product.findOne({ _id: req.params.id, isDeleted: false }).populate('priceHistory.changedBy', 'name');
  if (!product) throw ApiError.notFound('Product not found');
  const movements = await StockMovement.find({ product: product._id }).sort({ createdAt: -1 }).limit(20).populate('performedBy', 'name');
  res.json({ success: true, data: product, movements });
};

exports.create = async (req, res) => {
  const product = await createProduct({ ...req.body, image: publicPath(req.file) || '' }, req.user);
  res.status(201).json({ success: true, data: product, message: `Product ${product.code} created` });
};

exports.update = async (req, res) => {
  const product = await Product.findOne({ _id: req.params.id, isDeleted: false });
  if (!product) throw ApiError.notFound('Product not found');

  const { removeImage, ...fields } = req.body;
  const priceChanged = ['purchasePrice', 'sellingPrice', 'discount'].some((k) => fields[k] !== undefined && fields[k] !== product[k]);

  const oldImage = product.image;
  Object.assign(product, fields);
  if (req.file) product.image = publicPath(req.file);
  else if (removeImage) product.image = '';

  if (priceChanged) {
    product.priceHistory.push({
      purchasePrice: product.purchasePrice,
      sellingPrice: product.sellingPrice,
      discount: product.discount,
      changedBy: req.user._id,
    });
  }
  await product.save();
  if (oldImage && oldImage !== product.image) removeUpload(oldImage);

  res.json({ success: true, data: product, message: 'Product updated' });
};

exports.updatePrice = async (req, res) => {
  const product = await Product.findOne({ _id: req.params.id, isDeleted: false });
  if (!product) throw ApiError.notFound('Product not found');
  Object.assign(product, req.body);
  product.priceHistory.push({
    purchasePrice: product.purchasePrice,
    sellingPrice: product.sellingPrice,
    discount: product.discount,
    changedBy: req.user._id,
  });
  await product.save();
  res.json({ success: true, data: product, message: 'Prices updated. Existing invoices are not affected.' });
};

/**
 * Change the selling price of every active product by a percentage, in one
 * atomic update. Each product gets a price-history entry; existing invoices are
 * unaffected because they store their own price snapshot.
 */
exports.bulkPrice = async (req, res) => {
  const { percent } = req.body;
  const factor = 1 + percent / 100;
  const result = await Product.updateMany({ isDeleted: false }, [
    { $set: { sellingPrice: { $round: [{ $multiply: ['$sellingPrice', factor] }, 2] }, updatedAt: '$NOW' } },
    {
      $set: {
        priceHistory: {
          $concatArrays: [
            { $ifNull: ['$priceHistory', []] },
            [{ purchasePrice: '$purchasePrice', sellingPrice: '$sellingPrice', discount: '$discount', changedBy: req.user._id, changedAt: '$NOW' }],
          ],
        },
      },
    },
  ]);
  const n = result.modifiedCount;
  res.json({
    success: true,
    data: { percent, updated: n },
    message: `Selling price ${percent > 0 ? 'increased' : 'decreased'} by ${Math.abs(percent)}% for ${n} product${n === 1 ? '' : 's'}. Existing invoices are not affected.`,
  });
};

exports.remove = async (req, res) => {
  const product = await Product.findOneAndUpdate(
    { _id: req.params.id, isDeleted: false },
    { $set: { isDeleted: true, deletedAt: new Date(), deletedBy: req.user._id } },
    { new: true }
  );
  if (!product) throw ApiError.notFound('Product not found');
  res.json({ success: true, message: `Product ${product.code} removed. Sales history is kept.` });
};
