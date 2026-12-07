const { round2 } = require('../utils/helpers');

/** Discount amount for a base value. Flat discounts are capped at the base. */
function discountAmount(base, type, value) {
  const v = Math.max(0, Number(value) || 0);
  if (type === 'percent') return round2((base * Math.min(v, 100)) / 100);
  return round2(Math.min(v, base));
}

/**
 * Pure bill calculation, shared by the API (authoritative) and mirrored in
 * the frontend for the live preview. The server never trusts client totals.
 *
 * lines: [{ rate, purchasePrice, quantity, discountType, discountValue }]
 */
function calculateBill({ lines, overallDiscountType = 'flat', overallDiscountValue = 0, gstEnabled = false, gstRate = 0 }) {
  const items = lines.map((l) => {
    const gross = round2(l.rate * l.quantity);
    const disc = discountAmount(gross, l.discountType, l.discountValue);
    return { ...l, gross, discountAmount: disc, total: round2(gross - disc) };
  });

  const subtotal = round2(items.reduce((s, i) => s + i.gross, 0));
  const itemDiscountTotal = round2(items.reduce((s, i) => s + i.discountAmount, 0));
  const afterItemDiscounts = round2(subtotal - itemDiscountTotal);
  const overallDiscountAmount = discountAmount(afterItemDiscounts, overallDiscountType, overallDiscountValue);
  const taxableAmount = round2(afterItemDiscounts - overallDiscountAmount);

  const rate = gstEnabled ? Number(gstRate) || 0 : 0;
  const gstAmount = round2((taxableAmount * rate) / 100);
  const cgst = round2(gstAmount / 2);
  const sgst = round2(gstAmount - cgst);

  const exact = round2(taxableAmount + gstAmount);
  const grandTotal = Math.round(exact);
  const roundOff = round2(grandTotal - exact);

  return {
    items,
    subtotal,
    itemDiscountTotal,
    overallDiscountType,
    overallDiscountValue: Number(overallDiscountValue) || 0,
    overallDiscountAmount,
    taxableAmount,
    gstEnabled: Boolean(gstEnabled) && rate > 0,
    gstRate: rate,
    gstAmount,
    cgst,
    sgst,
    roundOff,
    grandTotal,
    totalQuantity: items.reduce((s, i) => s + i.quantity, 0),
    costTotal: round2(items.reduce((s, i) => s + (i.purchasePrice || 0) * i.quantity, 0)),
  };
}

module.exports = { calculateBill, discountAmount };
