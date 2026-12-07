const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const { nextSequence } = require('../models/Counter');
const { withTransaction } = require('../utils/transaction');

const formatProductCode = (seq) => `P${seq}`;

/**
 * Create a product with an auto-generated unique code (P5425, P5426, ...).
 * The counter is atomic, and the unique index on `code` is the final guard:
 * on a duplicate (e.g. imported data took a code) we take the next number.
 */
async function createProduct(data, user) {
  const MAX_ATTEMPTS = 5;
  for (let attempt = 1; ; attempt++) {
    try {
      return await withTransaction(async (session, onRollback) => {
        const code = formatProductCode(await nextSequence('product', session));
        const [product] = await Product.create(
          [
            {
              ...data,
              code,
              createdBy: user?._id,
              priceHistory: [
                {
                  purchasePrice: data.purchasePrice,
                  sellingPrice: data.sellingPrice,
                  discount: data.discount ?? 0,
                  changedBy: user?._id,
                },
              ],
            },
          ],
          { session }
        );
        onRollback(() => Product.deleteOne({ _id: product._id }));

        if (product.quantity > 0) {
          const [m] = await StockMovement.create(
            [
              {
                product: product._id,
                productCode: product.code,
                productName: product.name,
                type: 'INITIAL',
                quantity: product.quantity,
                before: 0,
                after: product.quantity,
                note: 'Opening stock',
                performedBy: user?._id,
              },
            ],
            { session }
          );
          onRollback(() => StockMovement.deleteOne({ _id: m._id }));
        }
        return product;
      });
    } catch (err) {
      const duplicateCode = err?.code === 11000 && (err.keyPattern?.code || err.keyValue?.code);
      if (!duplicateCode || attempt >= MAX_ATTEMPTS) throw err;
    }
  }
}

module.exports = { createProduct, formatProductCode };
