import { fileUrl } from './api';
import { dateTime, money, number, PAYMENT_LABELS } from './format';

// HTML versions of the web invoice (frontend/src/components/Invoice.jsx) for
// printing / PDF sharing with expo-print.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const br = (s) => esc(s).replace(/\n/g, '<br>');

export const amountInWords = (n) => {
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (x) => (x < 20 ? a[x] : `${b[Math.floor(x / 10)]}${x % 10 ? ` ${a[x % 10]}` : ''}`);
  const three = (x) => (x >= 100 ? `${a[Math.floor(x / 100)]} Hundred${x % 100 ? ` ${two(x % 100)}` : ''}` : two(x));
  let x = Math.floor(n);
  if (!x) return 'Zero';
  const parts = [];
  const crore = Math.floor(x / 1e7);
  x %= 1e7;
  const lakh = Math.floor(x / 1e5);
  x %= 1e5;
  const thousand = Math.floor(x / 1000);
  x %= 1000;
  if (crore) parts.push(`${three(crore)} Crore`);
  if (lakh) parts.push(`${two(lakh)} Lakh`);
  if (thousand) parts.push(`${two(thousand)} Thousand`);
  if (x) parts.push(three(x));
  return parts.join(' ');
};

const cancelledStamp = (sale) =>
  sale.status === 'CANCELLED'
    ? '<div style="position:fixed;top:38%;left:0;right:0;text-align:center;"><span style="display:inline-block;transform:rotate(-18deg);border:4px solid rgba(239,68,68,.6);color:rgba(239,68,68,.6);font-size:40px;font-weight:900;letter-spacing:6px;padding:6px 24px;border-radius:12px;">CANCELLED</span></div>'
    : '';

export function a4InvoiceHtml(sale, shop = {}) {
  const discount = sale.itemDiscountTotal + sale.overallDiscountAmount;
  const logo = shop.logo ? `<img src="${esc(fileUrl(shop.logo))}" style="width:64px;height:64px;object-fit:contain;border-radius:8px;margin-right:14px;">` : '';
  const rows = sale.items
    .map(
      (i, idx) => `<tr>
        <td class="m">${idx + 1}</td>
        <td>${esc(i.name)}${i.color ? `<span class="m"> · ${esc(i.color)}</span>` : ''}</td>
        <td class="mono">${esc(i.code)}</td>
        <td>${esc(i.size)}</td>
        <td class="r">${i.quantity}</td>
        <td class="r">${money(i.rate)}</td>
        <td class="r">${i.discountAmount ? `−${money(i.discountAmount)}` : '—'}</td>
        <td class="r b">${money(i.total)}</td>
      </tr>`
    )
    .join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  @page { size: A4; margin: 12mm; }
  body { font-family: -apple-system, Roboto, 'Segoe UI', Arial, sans-serif; font-size: 12.5px; color: #1c2131; margin: 0; }
  .m { color: #737b94; } .mono { font-family: monospace; font-size: 11px; } .r { text-align: right; } .b { font-weight: 600; }
  header { display: flex; justify-content: space-between; border-bottom: 2px solid #2d3648; padding-bottom: 16px; }
  h1 { font-size: 22px; margin: 0; }
  table.items { width: 100%; border-collapse: collapse; margin-top: 18px; }
  table.items th { background: #2d3648; color: #fff; text-align: left; font-size: 11px; padding: 7px 6px; }
  table.items td { border-bottom: 1px solid #e6e8ef; padding: 7px 6px; }
  table.totals td { padding: 2px 0; } table.totals td:first-child { color: #555d75; padding-right: 24px; }
  .label { font-size: 10px; font-weight: 700; letter-spacing: .06em; color: #a3a9bd; text-transform: uppercase; }
</style></head><body>
${cancelledStamp(sale)}
<header>
  <div style="display:flex;align-items:flex-start;">${logo}<div>
    <h1>${esc(shop.shopName)}</h1>
    ${shop.tagline ? `<div class="m">${esc(shop.tagline)}</div>` : ''}
    <div style="margin-top:4px;color:#434a60">${br(shop.address)}</div>
    <div style="color:#434a60">${shop.phone ? `Ph: ${esc(shop.phone)}` : ''}${shop.email ? ` · ${esc(shop.email)}` : ''}</div>
    ${shop.gstin ? `<div class="b">GSTIN: ${esc(shop.gstin)}</div>` : ''}
  </div></div>
  <div class="r">
    <div style="font-size:19px;font-weight:600;letter-spacing:.04em">${sale.gstEnabled ? 'TAX INVOICE' : 'INVOICE'}</div>
    <div style="margin-top:8px"><span class="m">Invoice No: </span><b class="mono" style="font-size:13px">${esc(sale.invoiceNo)}</b></div>
    <div><span class="m">Date: </span>${dateTime(sale.createdAt)}</div>
    <div><span class="m">Payment: </span>${PAYMENT_LABELS[sale.paymentMethod]}${sale.paymentReference ? ` (${esc(sale.paymentReference)})` : ''}</div>
  </div>
</header>
<div style="display:flex;justify-content:space-between;margin-top:14px">
  <div><div class="label">Billed to</div><div class="b">${esc(sale.customerName || 'Walk-in Customer')}</div>${sale.customerMobile ? `<div style="color:#434a60">${esc(sale.customerMobile)}</div>` : ''}</div>
  ${sale.createdByName ? `<div class="r"><div class="label">Billed by</div><div>${esc(sale.createdByName)}</div></div>` : ''}
</div>
<table class="items"><thead><tr><th>#</th><th>Product</th><th>Code</th><th>Size</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Discount</th><th class="r">Total</th></tr></thead><tbody>${rows}</tbody></table>
<div style="display:flex;justify-content:space-between;gap:24px;margin-top:14px">
  <div style="max-width:320px;color:#434a60">
    <div class="label">Amount in words</div>
    <div class="b" style="color:#2d3648">Rupees ${amountInWords(sale.grandTotal)} Only</div>
    ${shop.returnPolicy ? `<div style="margin-top:10px;font-size:11px">${esc(shop.returnPolicy)}</div>` : ''}
  </div>
  <table class="totals r" style="min-width:260px">
    <tr><td>Subtotal (${number(sale.totalQuantity)} items)</td><td>${money(sale.subtotal)}</td></tr>
    ${discount > 0 ? `<tr><td>Discount</td><td>−${money(discount)}</td></tr>` : ''}
    ${sale.gstEnabled ? `<tr><td>Taxable amount</td><td>${money(sale.taxableAmount)}</td></tr><tr><td>CGST @ ${sale.gstRate / 2}%</td><td>${money(sale.cgst)}</td></tr><tr><td>SGST @ ${sale.gstRate / 2}%</td><td>${money(sale.sgst)}</td></tr>` : ''}
    ${sale.roundOff !== 0 ? `<tr><td>Round off</td><td>${sale.roundOff > 0 ? '+' : ''}${money(sale.roundOff)}</td></tr>` : ''}
    <tr style="font-size:15px;font-weight:700"><td style="border-top:2px solid #2d3648;padding-top:6px;color:#1c2131">Grand total</td><td style="border-top:2px solid #2d3648;padding-top:6px">${money(sale.grandTotal)}</td></tr>
    ${sale.paymentMethod === 'CASH' && sale.changeReturned > 0 ? `<tr style="font-size:11px"><td>Received ${money(sale.amountReceived)}</td><td class="m">Change ${money(sale.changeReturned)}</td></tr>` : ''}
  </table>
</div>
<div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:40px;border-top:1px solid #e6e8ef;padding-top:14px">
  <div style="font-size:14px;font-weight:600;color:#363c4f">${esc(shop.invoiceFooter || 'Thank you for shopping with us!')}</div>
  <div style="text-align:center;font-size:11px;color:#555d75"><div style="height:36px;width:160px;border-bottom:1px solid #a3a9bd;margin-bottom:4px"></div>Authorised signatory</div>
</div>
</body></html>`;
}

const f2 = (n) => Number(n || 0).toFixed(2);

export function thermalReceiptHtml(sale, shop = {}) {
  const discount = sale.itemDiscountTotal + sale.overallDiscountAmount;
  const row = (l, r, bold) => `<div class="row${bold ? ' bold big' : ''}"><span>${l}</span><span>${r}</span></div>`;
  const dash = '<div class="dash"></div>';
  const items = sale.items
    .map(
      (i) => `<div style="margin-bottom:4px"><div>${esc(i.name)}</div>
      <div class="row small"><span style="flex:1">${esc(i.code)} · ${esc(i.size)}</span><span class="c1">${i.quantity}</span><span class="c2">${f2(i.rate)}</span><span class="c3">${f2(i.gross)}</span></div>
      ${i.discountAmount > 0 ? `<div class="row small"><span>&nbsp;&nbsp;Disc ${i.discountType === 'percent' ? `${i.discountValue}%` : ''}</span><span>-${f2(i.discountAmount)}</span></div>` : ''}</div>`
    )
    .join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<style>
  @page { size: 80mm auto; margin: 0; }
  body { width: 72mm; margin: 0 auto; padding: 5mm 0; font-family: 'Courier New', monospace; font-size: 11.5px; line-height: 1.35; color: #000; }
  .center { text-align: center; } .bold { font-weight: 700; } .big { font-size: 14px; } .small { font-size: 11px; }
  .row { display: flex; justify-content: space-between; gap: 6px; }
  .c1 { width: 26px; text-align: right; } .c2 { width: 56px; text-align: right; } .c3 { width: 64px; text-align: right; }
  .dash { border-top: 1px dashed #000; margin: 6px 0; }
</style></head><body>
${cancelledStamp(sale)}
<div class="center">
  ${shop.logo ? `<img src="${esc(fileUrl(shop.logo))}" style="height:44px;object-fit:contain;filter:grayscale(1)"><br>` : ''}
  <div class="bold" style="font-size:15px;text-transform:uppercase">${esc(shop.shopName)}</div>
  ${shop.address ? `<div>${br(shop.address)}</div>` : ''}
  ${shop.phone ? `<div>Ph: ${esc(shop.phone)}</div>` : ''}
  ${shop.gstin ? `<div>GSTIN: ${esc(shop.gstin)}</div>` : ''}
  <div class="bold" style="margin-top:4px">${sale.gstEnabled ? 'TAX INVOICE' : 'CASH MEMO'}</div>
</div>
${dash}
${row('Bill No:', esc(sale.invoiceNo))}
${row('Date:', dateTime(sale.createdAt))}
${sale.customerName ? row('Customer:', esc(sale.customerName)) : ''}
${sale.customerMobile ? row('Mobile:', esc(sale.customerMobile)) : ''}
${dash}
<div class="row bold"><span style="flex:1">Item</span><span class="c1">Qty</span><span class="c2">Rate</span><span class="c3">Amt</span></div>
${dash}
${items}
${dash}
${row(`Subtotal (${sale.totalQuantity} pcs)`, f2(sale.subtotal))}
${discount > 0 ? row('Discount', `-${f2(discount)}`) : ''}
${sale.gstEnabled ? row(`CGST ${sale.gstRate / 2}%`, f2(sale.cgst)) + row(`SGST ${sale.gstRate / 2}%`, f2(sale.sgst)) : ''}
${sale.roundOff !== 0 ? row('Round off', f2(sale.roundOff)) : ''}
${dash}
${row('TOTAL', `₹${f2(sale.grandTotal)}`, true)}
${dash}
${row('Paid by', PAYMENT_LABELS[sale.paymentMethod])}
${sale.paymentMethod === 'CASH' && sale.changeReturned > 0 ? row('Cash received', f2(sale.amountReceived)) + row('Change', f2(sale.changeReturned)) : ''}
${sale.loyaltyPointsEarned > 0 ? row('Points earned', sale.loyaltyPointsEarned) : ''}
${dash}
<div class="center" style="margin-top:6px"><div class="bold">${esc(shop.invoiceFooter || 'Thank you! Visit again.')}</div>${shop.returnPolicy ? `<div style="font-size:10px;margin-top:3px">${esc(shop.returnPolicy)}</div>` : ''}</div>
</body></html>`;
}

/** Short plain-text bill for sending on WhatsApp. */
export function invoiceText(sale, shop = {}) {
  const lines = sale.items.map((i) => `• ${i.name} (${i.size}) × ${i.quantity} = ${money(i.total)}`).join('\n');
  return `*${shop.shopName || 'Invoice'}*\nInvoice ${sale.invoiceNo} · ${dateTime(sale.createdAt)}\n\n${lines}\n\n*Total: ${money(sale.grandTotal)}* (${PAYMENT_LABELS[sale.paymentMethod]})${
    sale.loyaltyPointsEarned > 0 ? `\nPoints earned: ${sale.loyaltyPointsEarned}` : ''
  }\n\n${shop.invoiceFooter || 'Thank you for shopping with us!'}`;
}
