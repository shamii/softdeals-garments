import { createPortal } from 'react-dom';
import { fileUrl } from '../api/client';
import { PAYMENT_LABELS, dateTime, money, number } from '../utils/format';

/** Renders children only on paper: a hidden copy attached to <body>. */
export function PrintPortal({ children }) {
  return createPortal(<div className="print-portal">{children}</div>, document.body);
}

/** Inject an @page rule for the chosen paper, then open the print dialog. */
export function printInvoice(format) {
  const id = 'print-page-style';
  document.getElementById(id)?.remove();
  const style = document.createElement('style');
  style.id = id;
  style.textContent = format === 'thermal' ? '@page { size: 80mm auto; margin: 0; }' : '@page { size: A4; margin: 12mm; }';
  document.head.appendChild(style);
  // Let the browser apply the style before printing.
  setTimeout(() => window.print(), 50);
}

const amountInWords = (n) => {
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

function Cancelled({ sale }) {
  if (sale.status !== 'CANCELLED') return null;
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <span className="rotate-[-18deg] rounded-xl border-4 border-red-500/60 px-6 py-2 text-4xl font-black tracking-widest text-red-500/60">CANCELLED</span>
    </div>
  );
}

export function A4Invoice({ sale, shop }) {
  const discount = sale.itemDiscountTotal + sale.overallDiscountAmount;
  return (
    <div className="relative mx-auto w-full max-w-[210mm] bg-white p-8 text-[13px] text-ink-900 sm:p-10 print:max-w-none print:p-0">
      <Cancelled sale={sale} />
      <header className="flex items-start justify-between gap-6 border-b-2 border-ink-800 pb-5">
        <div className="flex items-start gap-4">
          {shop?.logo && <img src={fileUrl(shop.logo)} alt="" className="size-16 rounded-lg object-contain" />}
          <div>
            <h1 className="text-2xl font-bold">{shop?.shopName}</h1>
            {shop?.tagline && <p className="text-ink-500">{shop.tagline}</p>}
            <p className="mt-1 max-w-xs whitespace-pre-line text-ink-600">{shop?.address}</p>
            <p className="text-ink-600">
              {shop?.phone && `Ph: ${shop.phone}`}
              {shop?.email && ` · ${shop.email}`}
            </p>
            {shop?.gstin && <p className="font-medium">GSTIN: {shop.gstin}</p>}
          </div>
        </div>
        <div className="text-right">
          <p className="text-xl font-semibold tracking-wide text-ink-800">{sale.gstEnabled ? 'TAX INVOICE' : 'INVOICE'}</p>
          <p className="mt-2">
            <span className="text-ink-500">Invoice No: </span>
            <b className="font-mono">{sale.invoiceNo}</b>
          </p>
          <p>
            <span className="text-ink-500">Date: </span>
            {dateTime(sale.createdAt)}
          </p>
          <p>
            <span className="text-ink-500">Payment: </span>
            {PAYMENT_LABELS[sale.paymentMethod]}
            {sale.paymentReference && ` (${sale.paymentReference})`}
          </p>
        </div>
      </header>

      <section className="mt-4 flex justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-wide text-ink-400 uppercase">Billed to</p>
          <p className="font-medium">{sale.customerName || 'Walk-in Customer'}</p>
          {sale.customerMobile && <p className="text-ink-600">{sale.customerMobile}</p>}
        </div>
        {sale.createdByName && (
          <div className="text-right">
            <p className="text-xs font-semibold tracking-wide text-ink-400 uppercase">Billed by</p>
            <p>{sale.createdByName}</p>
          </div>
        )}
      </section>

      <table className="mt-5 w-full border-collapse">
        <thead>
          <tr className="bg-ink-800 text-left text-xs text-white">
            <th className="px-2 py-2">#</th>
            <th className="px-2 py-2">Product</th>
            <th className="px-2 py-2">Code</th>
            <th className="px-2 py-2">Size</th>
            <th className="px-2 py-2 text-right">Qty</th>
            <th className="px-2 py-2 text-right">Rate</th>
            <th className="px-2 py-2 text-right">Discount</th>
            <th className="px-2 py-2 text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          {sale.items.map((i, idx) => (
            <tr key={idx} className="border-b border-ink-100">
              <td className="px-2 py-2 text-ink-500">{idx + 1}</td>
              <td className="px-2 py-2">
                {i.name}
                {i.color && <span className="text-ink-400"> · {i.color}</span>}
              </td>
              <td className="px-2 py-2 font-mono text-xs">{i.code}</td>
              <td className="px-2 py-2">{i.size}</td>
              <td className="num px-2 py-2 text-right">{i.quantity}</td>
              <td className="num px-2 py-2 text-right">{money(i.rate)}</td>
              <td className="num px-2 py-2 text-right">{i.discountAmount ? `−${money(i.discountAmount)}` : '—'}</td>
              <td className="num px-2 py-2 text-right font-medium">{money(i.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <section className="mt-4 flex flex-col-reverse gap-6 sm:flex-row sm:justify-between">
        <div className="max-w-sm text-ink-600">
          <p className="text-xs font-semibold tracking-wide text-ink-400 uppercase">Amount in words</p>
          <p className="font-medium text-ink-800">Rupees {amountInWords(sale.grandTotal)} Only</p>
          {shop?.returnPolicy && <p className="mt-3 text-xs">{shop.returnPolicy}</p>}
        </div>
        <table className="num w-full text-right sm:w-72">
          <tbody className="[&_td]:py-0.5">
            <tr>
              <td className="text-ink-500">Subtotal ({number(sale.totalQuantity)} items)</td>
              <td>{money(sale.subtotal)}</td>
            </tr>
            {discount > 0 && (
              <tr>
                <td className="text-ink-500">Discount</td>
                <td>−{money(discount)}</td>
              </tr>
            )}
            {sale.gstEnabled && (
              <>
                <tr>
                  <td className="text-ink-500">Taxable amount</td>
                  <td>{money(sale.taxableAmount)}</td>
                </tr>
                <tr>
                  <td className="text-ink-500">CGST @ {sale.gstRate / 2}%</td>
                  <td>{money(sale.cgst)}</td>
                </tr>
                <tr>
                  <td className="text-ink-500">SGST @ {sale.gstRate / 2}%</td>
                  <td>{money(sale.sgst)}</td>
                </tr>
              </>
            )}
            {sale.roundOff !== 0 && (
              <tr>
                <td className="text-ink-500">Round off</td>
                <td>{sale.roundOff > 0 ? '+' : ''}{money(sale.roundOff)}</td>
              </tr>
            )}
            <tr className="border-t-2 border-ink-800 text-base font-bold">
              <td className="pt-2">Grand total</td>
              <td className="pt-2">{money(sale.grandTotal)}</td>
            </tr>
            {sale.paymentMethod === 'CASH' && sale.changeReturned > 0 && (
              <tr className="text-xs text-ink-500">
                <td>Received {money(sale.amountReceived)}</td>
                <td>Change {money(sale.changeReturned)}</td>
              </tr>
            )}
          </tbody>
        </table>
      </section>

      <footer className="mt-10 flex items-end justify-between border-t border-ink-100 pt-4">
        <p className="text-base font-medium text-ink-700">{shop?.invoiceFooter || 'Thank you for shopping with us!'}</p>
        <div className="text-center text-xs text-ink-500">
          <div className="mb-1 h-10 w-40 border-b border-ink-300" />
          Authorised signatory
        </div>
      </footer>
    </div>
  );
}

const Row = ({ l, r, bold }) => (
  <div className={`flex justify-between gap-2 ${bold ? 'text-[14px] font-bold' : ''}`}>
    <span>{l}</span>
    <span className="num">{r}</span>
  </div>
);
const Dash = () => <div className="my-1.5 border-t border-dashed border-black" />;

/** 80mm thermal receipt (~72mm printable width), monospace like a real slip. */
export function ThermalReceipt({ sale, shop }) {
  const discount = sale.itemDiscountTotal + sale.overallDiscountAmount;
  return (
    <div className="relative mx-auto w-[80mm] bg-white px-[4mm] py-[5mm] font-mono text-[11.5px] leading-snug text-black">
      <Cancelled sale={sale} />
      <div className="text-center">
        {shop?.logo && <img src={fileUrl(shop.logo)} alt="" className="mx-auto mb-1 h-12 object-contain grayscale" />}
        <p className="text-[15px] font-bold uppercase">{shop?.shopName}</p>
        {shop?.address && <p className="whitespace-pre-line">{shop.address}</p>}
        {shop?.phone && <p>Ph: {shop.phone}</p>}
        {shop?.gstin && <p>GSTIN: {shop.gstin}</p>}
        <p className="mt-1 font-bold">{sale.gstEnabled ? 'TAX INVOICE' : 'CASH MEMO'}</p>
      </div>
      <Dash />
      <Row l="Bill No:" r={sale.invoiceNo} />
      <Row l="Date:" r={dateTime(sale.createdAt)} />
      {sale.customerName && <Row l="Customer:" r={sale.customerName} />}
      {sale.customerMobile && <Row l="Mobile:" r={sale.customerMobile} />}
      <Dash />
      <div className="flex font-bold">
        <span className="flex-1">Item</span>
        <span className="w-8 text-right">Qty</span>
        <span className="w-16 text-right">Rate</span>
        <span className="w-[4.5rem] text-right">Amt</span>
      </div>
      <Dash />
      {sale.items.map((i, idx) => (
        <div key={idx} className="mb-1">
          <p className="break-words">{i.name}</p>
          <div className="flex text-[11px]">
            <span className="flex-1">
              {i.code} · {i.size}
            </span>
            <span className="num w-8 text-right">{i.quantity}</span>
            <span className="num w-16 text-right">{i.rate.toFixed(2)}</span>
            <span className="num w-[4.5rem] text-right">{i.gross.toFixed(2)}</span>
          </div>
          {i.discountAmount > 0 && (
            <div className="flex justify-between text-[11px]">
              <span>  Disc {i.discountType === 'percent' ? `${i.discountValue}%` : ''}</span>
              <span className="num">-{i.discountAmount.toFixed(2)}</span>
            </div>
          )}
        </div>
      ))}
      <Dash />
      <Row l={`Subtotal (${sale.totalQuantity} pcs)`} r={sale.subtotal.toFixed(2)} />
      {discount > 0 && <Row l="Discount" r={`-${discount.toFixed(2)}`} />}
      {sale.gstEnabled && (
        <>
          <Row l={`CGST ${sale.gstRate / 2}%`} r={sale.cgst.toFixed(2)} />
          <Row l={`SGST ${sale.gstRate / 2}%`} r={sale.sgst.toFixed(2)} />
        </>
      )}
      {sale.roundOff !== 0 && <Row l="Round off" r={sale.roundOff.toFixed(2)} />}
      <Dash />
      <Row l="TOTAL" r={`₹${sale.grandTotal.toFixed(2)}`} bold />
      <Dash />
      <Row l="Paid by" r={PAYMENT_LABELS[sale.paymentMethod]} />
      {sale.paymentMethod === 'CASH' && sale.changeReturned > 0 && (
        <>
          <Row l="Cash received" r={sale.amountReceived.toFixed(2)} />
          <Row l="Change" r={sale.changeReturned.toFixed(2)} />
        </>
      )}
      {sale.loyaltyPointsEarned > 0 && <Row l="Points earned" r={sale.loyaltyPointsEarned} />}
      <Dash />
      <div className="mt-2 text-center">
        <p className="font-bold">{shop?.invoiceFooter || 'Thank you! Visit again.'}</p>
        {shop?.returnPolicy && <p className="mt-1 text-[10px]">{shop.returnPolicy}</p>}
      </div>
    </div>
  );
}
