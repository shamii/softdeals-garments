// Mirror of backend/src/services/billing.js, used for the live POS preview.
// The server recalculates everything; these numbers are display-only.

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export function discountAmount(base, type, value) {
  const v = Math.max(0, Number(value) || 0);
  if (type === 'percent') return round2((base * Math.min(v, 100)) / 100);
  return round2(Math.min(v, base));
}

export function calculateBill({ lines, overallDiscountType = 'flat', overallDiscountValue = 0, gstEnabled = false, gstRate = 0 }) {
  const items = lines.map((l) => {
    const gross = round2(l.rate * l.quantity);
    const disc = discountAmount(gross, l.discountType, l.discountValue);
    return { ...l, gross, discountAmount: disc, total: round2(gross - disc) };
  });
  const subtotal = round2(items.reduce((s, i) => s + i.gross, 0));
  const itemDiscountTotal = round2(items.reduce((s, i) => s + i.discountAmount, 0));
  const afterItem = round2(subtotal - itemDiscountTotal);
  const overallDiscountAmount = discountAmount(afterItem, overallDiscountType, overallDiscountValue);
  const taxableAmount = round2(afterItem - overallDiscountAmount);
  const rate = gstEnabled ? Number(gstRate) || 0 : 0;
  const gstAmount = round2((taxableAmount * rate) / 100);
  const exact = round2(taxableAmount + gstAmount);
  const grandTotal = Math.round(exact);
  return {
    items,
    subtotal,
    itemDiscountTotal,
    overallDiscountAmount,
    taxableAmount,
    gstRate: rate,
    gstAmount,
    roundOff: round2(grandTotal - exact),
    grandTotal,
    totalQuantity: items.reduce((s, i) => s + i.quantity, 0),
  };
}
