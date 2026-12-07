const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const ApiError = require('../utils/ApiError');

/**
 * Atomically change a product's stock and log the movement.
 * A negative `change` only succeeds if enough stock exists (never below zero).
 * Must be called inside withTransaction(); pass its session and onRollback.
 */
async function applyStockChange({ productId, change, type, note = '', reference = '', saleId, user, session, onRollback, allowDeleted = false }) {
  if (!Number.isInteger(change) || change === 0) throw ApiError.badRequest('Quantity must be a non-zero whole number');

  const filter = { _id: productId };
  if (!allowDeleted) filter.isDeleted = false;
  if (change < 0) filter.quantity = { $gte: -change };

  const updated = await Product.findOneAndUpdate(filter, { $inc: { quantity: change } }, { new: true, session });

  if (!updated) {
    const current = await Product.findById(productId).session(session).select('name code quantity isDeleted');
    if (!current || (current.isDeleted && !allowDeleted)) throw ApiError.notFound('Product not found or has been removed');
    throw ApiError.conflict(
      `Insufficient stock for ${current.name} (${current.code}). Available: ${current.quantity}, requested: ${-change}`
    );
  }
  onRollback?.(() => Product.updateOne({ _id: productId }, { $inc: { quantity: -change } }));

  const [movement] = await StockMovement.create(
    [
      {
        product: updated._id,
        productCode: updated.code,
        productName: updated.name,
        type,
        quantity: change,
        before: updated.quantity - change,
        after: updated.quantity,
        reference,
        sale: saleId,
        note,
        performedBy: user?._id,
      },
    ],
    { session }
  );
  onRollback?.(() => StockMovement.deleteOne({ _id: movement._id }));

  return { product: updated, movement };
}

module.exports = { applyStockChange };
