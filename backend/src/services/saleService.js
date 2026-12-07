const Product = require('../models/Product');
const Sale = require('../models/Sale');
const Customer = require('../models/Customer');
const Setting = require('../models/Setting');
const { nextSequence } = require('../models/Counter');
const ApiError = require('../utils/ApiError');
const { round2 } = require('../utils/helpers');
const { withTransaction } = require('../utils/transaction');
const { applyStockChange } = require('./stockService');
const { calculateBill } = require('./billing');

async function nextInvoiceNo(prefix, session) {
  const year = new Date().getFullYear();
  const seq = await nextSequence(`invoice-${year}`, session);
  return `${prefix || 'INV'}-${year}-${String(seq).padStart(6, '0')}`;
}

/** Find the customer by id, or by mobile (creating them if new). */
async function resolveCustomer({ customerId, customer }, session) {
  if (customerId) {
    const found = await Customer.findById(customerId).session(session);
    if (!found) throw ApiError.notFound('Customer not found');
    return found;
  }
  if (customer?.mobile) {
    const existing = await Customer.findOne({ mobile: customer.mobile }).session(session);
    if (existing) return existing;
    const [created] = await Customer.create([{ name: customer.name || 'Walk-in Customer', mobile: customer.mobile }], { session });
    return created;
  }
  return null;
}

/**
 * Complete a sale in one transaction:
 * price snapshot -> totals -> stock decrement (never below 0) -> invoice -> customer stats.
 */
async function createSale(input, user) {
  const settings = await Setting.current();

  const ids = input.items.map((i) => i.productId);
  if (new Set(ids).size !== ids.length) throw ApiError.badRequest('Each product may appear only once in a bill; adjust its quantity instead');

  return withTransaction(async (session, onRollback) => {
    const products = await Product.find({ _id: { $in: ids }, isDeleted: false }).session(session);
    const byId = new Map(products.map((p) => [p._id.toString(), p]));

    const lines = input.items.map((item) => {
      const p = byId.get(item.productId);
      if (!p) throw ApiError.notFound('One of the products in the cart was not found or has been removed');
      if (item.quantity > p.quantity) {
        throw ApiError.conflict(`Insufficient stock for ${p.name} (${p.code}). Available: ${p.quantity}, requested: ${item.quantity}`);
      }
      return {
        product: p._id,
        code: p.code,
        name: p.name,
        category: p.category,
        brand: p.brand,
        size: p.size,
        color: p.color,
        rate: p.sellingPrice, // always the current price from the DB, never the client's
        purchasePrice: p.purchasePrice,
        quantity: item.quantity,
        discountType: item.discountType ?? 'percent',
        discountValue: item.discountValue ?? 0,
      };
    });

    const bill = calculateBill({
      lines,
      overallDiscountType: input.overallDiscountType,
      overallDiscountValue: input.overallDiscountValue,
      gstEnabled: input.gstEnabled ?? settings.gstEnabled,
      gstRate: input.gstRate ?? settings.gstRate,
    });

    let amountReceived = bill.grandTotal;
    let changeReturned = 0;
    if (input.paymentMethod === 'CASH' && input.amountReceived != null) {
      if (input.amountReceived < bill.grandTotal) {
        throw ApiError.badRequest(`Cash received (${input.amountReceived}) is less than the payable amount (${bill.grandTotal})`);
      }
      amountReceived = round2(input.amountReceived);
      changeReturned = round2(amountReceived - bill.grandTotal);
    }

    const customer = await resolveCustomer(input, session);
    const loyaltyPointsEarned =
      customer && settings.loyaltyEnabled ? Math.floor(bill.grandTotal / settings.loyaltyAmountPerPoint) : 0;

    const invoiceNo = await nextInvoiceNo(settings.invoicePrefix, session);

    const [sale] = await Sale.create(
      [
        {
          invoiceNo,
          ...bill,
          customer: customer?._id,
          customerName: customer?.name || input.customer?.name || '',
          customerMobile: customer?.mobile || '',
          paymentMethod: input.paymentMethod,
          paymentReference: input.paymentReference || '',
          amountReceived,
          changeReturned,
          loyaltyPointsEarned,
          notes: input.notes || '',
          createdBy: user._id,
          createdByName: user.name,
          auditLog: [{ action: 'CREATED', by: user._id, byName: user.name }],
        },
      ],
      { session }
    );
    onRollback(() => Sale.deleteOne({ _id: sale._id }));

    // Atomic conditional decrement: fails if another bill took the stock first.
    for (const line of bill.items) {
      await applyStockChange({
        productId: line.product,
        change: -line.quantity,
        type: 'SALE',
        reference: invoiceNo,
        saleId: sale._id,
        user,
        session,
        onRollback,
      });
    }

    if (customer) {
      await Customer.updateOne(
        { _id: customer._id },
        { $inc: { totalPurchases: 1, totalSpent: bill.grandTotal, loyaltyPoints: loyaltyPointsEarned }, $set: { lastPurchaseAt: new Date() } },
        { session }
      );
      onRollback(() =>
        Customer.updateOne(
          { _id: customer._id },
          { $inc: { totalPurchases: -1, totalSpent: -bill.grandTotal, loyaltyPoints: -loyaltyPointsEarned } }
        )
      );
    }

    return sale;
  });
}

/** Cancel a completed sale: restore stock, reverse customer stats, log audit. */
async function cancelSale(saleId, reason, user) {
  return withTransaction(async (session, onRollback) => {
    const sale = await Sale.findOneAndUpdate(
      { _id: saleId, status: 'COMPLETED' },
      {
        $set: { status: 'CANCELLED', cancelledAt: new Date(), cancelledBy: user._id, cancelReason: reason },
        $push: { auditLog: { action: 'CANCELLED', by: user._id, byName: user.name, note: reason } },
      },
      { new: true, session }
    );
    if (!sale) {
      const exists = await Sale.exists({ _id: saleId }).session(session);
      throw exists ? ApiError.conflict('This sale is already cancelled') : ApiError.notFound('Sale not found');
    }
    onRollback(() =>
      Sale.updateOne(
        { _id: saleId },
        { $set: { status: 'COMPLETED' }, $unset: { cancelledAt: 1, cancelledBy: 1, cancelReason: 1 }, $pop: { auditLog: 1 } }
      )
    );

    for (const item of sale.items) {
      // allowDeleted: stock returns even if the product was removed later.
      const exists = await Product.exists({ _id: item.product }).session(session);
      if (!exists) continue;
      await applyStockChange({
        productId: item.product,
        change: item.quantity,
        type: 'SALE_CANCEL',
        reference: sale.invoiceNo,
        saleId: sale._id,
        note: `Cancelled: ${reason}`,
        user,
        session,
        onRollback,
        allowDeleted: true,
      });
    }

    if (sale.customer) {
      const pts = sale.loyaltyPointsEarned || 0;
      const before = await Customer.findById(sale.customer).session(session).select('loyaltyPoints totalPurchases totalSpent');
      if (before) {
        await Customer.updateOne(
          { _id: sale.customer },
          {
            $set: {
              totalPurchases: Math.max(0, before.totalPurchases - 1),
              totalSpent: Math.max(0, round2(before.totalSpent - sale.grandTotal)),
              loyaltyPoints: Math.max(0, before.loyaltyPoints - pts),
            },
          },
          { session }
        );
        onRollback(() =>
          Customer.updateOne(
            { _id: sale.customer },
            { $set: { totalPurchases: before.totalPurchases, totalSpent: before.totalSpent, loyaltyPoints: before.loyaltyPoints } }
          )
        );
      }
    }

    return sale;
  });
}

module.exports = { createSale, cancelSale };
