import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Banknote, CheckCircle2, CreditCard, Minus, Plus, Printer, ReceiptText, ScanLine, Shirt, ShoppingBag, Smartphone, Trash2, UserRound, Wallet, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import api, { errorMessage, fileUrl } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useDebounce } from '../hooks';
import { calculateBill } from '../utils/billing';
import { money } from '../utils/format';
import { A4Invoice, PrintPortal, ThermalReceipt, printInvoice } from '../components/Invoice';
import { Badge, Button, Field, Input, Modal, Segmented, Spinner, cx } from '../components/ui';

const PAYMENTS = [
  { value: 'CASH', label: 'Cash', icon: Banknote },
  { value: 'UPI', label: 'UPI', icon: Smartphone },
  { value: 'CARD', label: 'Card', icon: CreditCard },
  { value: 'OTHER', label: 'Other', icon: Wallet },
];

function DiscountInput({ type, value, onChange, max }) {
  return (
    <div className="flex h-8 overflow-hidden rounded-lg border border-ink-200 bg-white focus-within:border-brand-500">
      <input
        type="number"
        min="0"
        max={type === 'percent' ? 100 : max}
        step="0.01"
        value={value}
        onChange={(e) => onChange({ type, value: e.target.value })}
        className="num w-14 px-2 text-right text-xs outline-none"
        aria-label="Discount"
      />
      <button type="button" onClick={() => onChange({ type: type === 'percent' ? 'flat' : 'percent', value })} className="border-l border-ink-200 bg-ink-50 px-2 text-xs font-medium text-ink-600 hover:bg-ink-100" title="Switch % / ₹">
        {type === 'percent' ? '%' : '₹'}
      </button>
    </div>
  );
}

export default function POS() {
  const { settings } = useAuth();
  const navigate = useNavigate();
  const searchRef = useRef(null);

  const [query, setQuery] = useState('');
  const q = useDebounce(query, 200);
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const [cart, setCart] = useState([]); // { product, quantity, discountType, discountValue }
  const [mobileTab, setMobileTab] = useState('products');
  const [customer, setCustomer] = useState({ mobile: '', name: '', record: null, looking: false });
  const [overall, setOverall] = useState({ type: 'flat', value: '' });
  const [gstEnabled, setGstEnabled] = useState(settings?.gstEnabled ?? false);
  const [gstRate, setGstRate] = useState(settings?.gstRate ?? 5);
  const [payment, setPayment] = useState('CASH');
  const [received, setReceived] = useState('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [printFormat, setPrintFormat] = useState(settings?.defaultPrintFormat || 'thermal');

  useEffect(() => {
    if (settings) {
      setGstEnabled(settings.gstEnabled);
      setGstRate(settings.gstRate);
      setPrintFormat(settings.defaultPrintFormat);
    }
  }, [settings]);

  // Product search (code or name)
  useEffect(() => {
    let cancelled = false;
    setSearching(true);
    const req = q.trim() ? api.get('/products/lookup', { params: { q } }) : api.get('/products', { params: { limit: 24, sort: 'name', stock: 'in' } });
    req
      .then((res) => !cancelled && setResults(res.data.data))
      .catch((err) => !cancelled && toast.error(errorMessage(err)))
      .finally(() => !cancelled && setSearching(false));
    return () => {
      cancelled = true;
    };
  }, [q, done]);

  const addToCart = useCallback((p) => {
    if (p.quantity <= 0) return toast.error(`${p.name} is out of stock`);
    setCart((c) => {
      const idx = c.findIndex((l) => l.product._id === p._id);
      if (idx >= 0) {
        if (c[idx].quantity >= p.quantity) {
          toast.error(`Only ${p.quantity} of ${p.code} in stock`);
          return c;
        }
        return c.map((l, i) => (i === idx ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [...c, { product: p, quantity: 1, discountType: 'percent', discountValue: p.discount || '' }];
    });
  }, []);

  const setQty = (id, qty) =>
    setCart((c) =>
      c.map((l) => {
        if (l.product._id !== id) return l;
        const n = Math.max(1, Math.floor(Number(qty) || 1));
        if (n > l.product.quantity) {
          toast.error(`Only ${l.product.quantity} of ${l.product.code} in stock`);
          return { ...l, quantity: l.product.quantity };
        }
        return { ...l, quantity: n };
      })
    );
  const removeLine = (id) => setCart((c) => c.filter((l) => l.product._id !== id));

  const onSearchKey = async (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const term = query.trim();
    if (!term) return;
    try {
      const res = await api.get('/products/lookup', { params: { q: term } });
      const list = res.data.data;
      const exact = list.find((p) => p.code.toUpperCase() === term.toUpperCase());
      if (exact || list.length === 1) {
        addToCart(exact || list[0]);
        setQuery('');
      } else if (!list.length) toast.error(`No product found for "${term}"`);
      else setResults(list);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  // Customer lookup by mobile
  useEffect(() => {
    const m = customer.mobile;
    if (!/^\d{10,15}$/.test(m)) {
      if (customer.record) setCustomer((c) => ({ ...c, record: null }));
      return;
    }
    let cancelled = false;
    setCustomer((c) => ({ ...c, looking: true }));
    api
      .get(`/customers/mobile/${m}`)
      .then((res) => !cancelled && setCustomer((c) => ({ ...c, record: res.data.data, name: res.data.data?.name || c.name, looking: false })))
      .catch(() => !cancelled && setCustomer((c) => ({ ...c, looking: false })));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer.mobile]);

  const bill = useMemo(
    () =>
      calculateBill({
        lines: cart.map((l) => ({ rate: l.product.sellingPrice, quantity: l.quantity, discountType: l.discountType, discountValue: l.discountValue })),
        overallDiscountType: overall.type,
        overallDiscountValue: overall.value,
        gstEnabled,
        gstRate,
      }),
    [cart, overall, gstEnabled, gstRate]
  );
  const change = payment === 'CASH' && received !== '' ? Number(received) - bill.grandTotal : null;

  const reset = () => {
    setCart([]);
    setCustomer({ mobile: '', name: '', record: null, looking: false });
    setOverall({ type: 'flat', value: '' });
    setPayment('CASH');
    setReceived('');
    setReference('');
    setNotes('');
    setMobileTab('products');
    setTimeout(() => searchRef.current?.focus(), 50);
  };

  const checkout = useCallback(async () => {
    if (!cart.length || busy) return;
    if (customer.mobile && !/^\d{10,15}$/.test(customer.mobile)) return toast.error('Enter a valid 10-digit mobile number or leave it empty');
    if (payment === 'CASH' && received !== '' && Number(received) < bill.grandTotal) return toast.error('Cash received is less than the payable amount');
    setBusy(true);
    try {
      const res = await api.post('/sales', {
        items: cart.map((l) => ({ productId: l.product._id, quantity: l.quantity, discountType: l.discountType, discountValue: Number(l.discountValue) || 0 })),
        ...(customer.record ? { customerId: customer.record._id } : customer.mobile ? { customer: { mobile: customer.mobile, name: customer.name.trim() || undefined } } : {}),
        overallDiscountType: overall.type,
        overallDiscountValue: Number(overall.value) || 0,
        gstEnabled,
        gstRate: Number(gstRate) || 0,
        paymentMethod: payment,
        paymentReference: reference.trim() || undefined,
        amountReceived: payment === 'CASH' && received !== '' ? Number(received) : undefined,
        notes: notes.trim() || undefined,
      });
      setDone(res.data.data);
      toast.success(res.data.message);
      reset();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not complete the sale'));
    } finally {
      setBusy(false);
    }
  }, [cart, busy, customer, payment, received, bill.grandTotal, overall, gstEnabled, gstRate, reference, notes]);

  // Shortcuts: "/" or F2 focus search, F9 completes the sale.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) || e.key === 'F2') {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === 'F9') {
        e.preventDefault();
        checkout();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [checkout]);

  const cartPanel = (
    <div className="card flex flex-col lg:sticky lg:top-24 lg:max-h-[calc(100vh-7.5rem)]">
      <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4">
        <h2 className="flex items-center gap-2 font-semibold text-ink-900">
          <ShoppingBag className="size-5 text-brand-600" /> Current bill
          {bill.totalQuantity > 0 && <Badge color="blue">{bill.totalQuantity} pcs</Badge>}
        </h2>
        {cart.length > 0 && (
          <button onClick={() => setCart([])} className="text-xs font-medium text-red-600 hover:underline">
            Clear
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="min-h-32 px-3 py-2">
        {!cart.length ? (
          <div className="flex flex-col items-center justify-center py-10 text-center text-sm text-ink-400">
            <ScanLine className="mb-2 size-8 text-ink-300" />
            Scan or type a product code, or tap a product to add it.
          </div>
        ) : (
          <ul className="divide-y divide-ink-100">
            {cart.map((l) => {
              const line = bill.items[cart.indexOf(l)];
              return (
                <li key={l.product._id} className="px-2 py-3">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink-900">{l.product.name}</p>
                      <p className="text-xs text-ink-400">
                        <span className="font-mono">{l.product.code}</span> · {l.product.size} · {money(l.product.sellingPrice)}
                      </p>
                    </div>
                    <button onClick={() => removeLine(l.product._id)} className="rounded p-1 text-ink-300 hover:bg-red-50 hover:text-red-600" aria-label="Remove item">
                      <X className="size-4" />
                    </button>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="flex h-8 items-center rounded-lg border border-ink-200">
                      <button className="grid h-full w-8 place-items-center text-ink-500 hover:bg-ink-50 disabled:opacity-30" disabled={l.quantity <= 1} onClick={() => setQty(l.product._id, l.quantity - 1)} aria-label="Decrease">
                        <Minus className="size-3.5" />
                      </button>
                      <input className="num h-full w-10 border-x border-ink-200 text-center text-sm outline-none" value={l.quantity} onChange={(e) => setQty(l.product._id, e.target.value)} inputMode="numeric" aria-label="Quantity" />
                      <button className="grid h-full w-8 place-items-center text-ink-500 hover:bg-ink-50 disabled:opacity-30" disabled={l.quantity >= l.product.quantity} onClick={() => setQty(l.product._id, l.quantity + 1)} aria-label="Increase">
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                    <DiscountInput type={l.discountType} value={l.discountValue} max={line?.gross} onChange={({ type, value }) => setCart((c) => c.map((x) => (x === l ? { ...x, discountType: type, discountValue: value } : x)))} />
                    <div className="ml-auto text-right">
                      {line?.discountAmount > 0 && <p className="num text-[11px] text-ink-400 line-through">{money(line.gross)}</p>}
                      <p className="num text-sm font-semibold text-ink-900">{money(line?.total)}</p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="space-y-3 border-t border-ink-100 px-5 py-4">
        <div className="grid grid-cols-2 gap-2">
          <div className="relative">
            <UserRound className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-300" />
            <input className="input h-9 py-0 pl-9 text-sm" placeholder="Customer mobile" inputMode="numeric" maxLength={15} value={customer.mobile} onChange={(e) => setCustomer((c) => ({ ...c, mobile: e.target.value.replace(/\D/g, '') }))} />
            {customer.looking && <Spinner className="absolute top-2 right-2 size-4" />}
          </div>
          <input className="input h-9 py-0 text-sm" placeholder={customer.record ? '' : 'Name (new customer)'} value={customer.name} disabled={Boolean(customer.record)} onChange={(e) => setCustomer((c) => ({ ...c, name: e.target.value }))} />
        </div>
        {customer.record && (
          <p className="-mt-1 text-xs text-emerald-700">
            Returning customer · {customer.record.totalPurchases} bills · {customer.record.loyaltyPoints} points
          </p>
        )}

        <div className="flex items-center gap-2 text-sm">
          <span className="flex-1 text-ink-500">Bill discount</span>
          <DiscountInput type={overall.type} value={overall.value} onChange={setOverall} />
        </div>
        <div className="flex items-center gap-2 text-sm">
          <label className="flex flex-1 cursor-pointer items-center gap-2 text-ink-500">
            <input type="checkbox" className="size-4 accent-brand-600" checked={gstEnabled} onChange={(e) => setGstEnabled(e.target.checked)} /> Apply GST
          </label>
          {gstEnabled && (
            <div className="flex h-8 items-center overflow-hidden rounded-lg border border-ink-200">
              <input type="number" min="0" max="28" step="0.5" value={gstRate} onChange={(e) => setGstRate(e.target.value)} className="num w-14 px-2 text-right text-xs outline-none" aria-label="GST rate" />
              <span className="border-l border-ink-200 bg-ink-50 px-2 py-1.5 text-xs">%</span>
            </div>
          )}
        </div>
      </div>
      </div>

      <div className="shrink-0 space-y-3 border-t border-ink-100 px-5 py-4">
        <dl className="num space-y-1 rounded-xl bg-ink-50 px-4 py-3 text-sm">
          <div className="flex justify-between text-ink-500">
            <dt>Subtotal</dt>
            <dd>{money(bill.subtotal)}</dd>
          </div>
          {bill.itemDiscountTotal + bill.overallDiscountAmount > 0 && (
            <div className="flex justify-between text-emerald-700">
              <dt>Discount</dt>
              <dd>−{money(bill.itemDiscountTotal + bill.overallDiscountAmount)}</dd>
            </div>
          )}
          {gstEnabled && bill.gstAmount > 0 && (
            <div className="flex justify-between text-ink-500">
              <dt>GST ({bill.gstRate}%)</dt>
              <dd>{money(bill.gstAmount)}</dd>
            </div>
          )}
          {bill.roundOff !== 0 && (
            <div className="flex justify-between text-ink-400">
              <dt>Round off</dt>
              <dd>{money(bill.roundOff)}</dd>
            </div>
          )}
          <div className="flex items-baseline justify-between border-t border-ink-200 pt-2 text-ink-900">
            <dt className="font-medium">Payable</dt>
            <dd className="text-2xl font-bold">{money(bill.grandTotal)}</dd>
          </div>
        </dl>

        <div className="grid grid-cols-4 gap-2">
          {PAYMENTS.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              onClick={() => setPayment(value)}
              className={cx('flex flex-col items-center gap-1 rounded-xl border py-2 text-xs font-medium transition', payment === value ? 'border-ink-800 bg-ink-800 text-white' : 'border-ink-200 text-ink-600 hover:bg-ink-50')}
            >
              <Icon className="size-4" />
              {label}
            </button>
          ))}
        </div>
        {payment === 'CASH' ? (
          <div className="grid grid-cols-2 gap-2">
            <input className="input num h-9 py-0 text-sm" type="number" min="0" placeholder="Cash received" value={received} onChange={(e) => setReceived(e.target.value)} />
            <div className={cx('flex items-center justify-between rounded-xl px-3 text-sm', change === null ? 'bg-ink-50 text-ink-400' : change < 0 ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700')}>
              <span>{change !== null && change < 0 ? 'Short' : 'Change'}</span>
              <span className="num font-semibold">{change === null ? '—' : money(Math.abs(change))}</span>
            </div>
          </div>
        ) : (
          <input className="input h-9 py-0 text-sm" placeholder={payment === 'UPI' ? 'UPI transaction ID (optional)' : payment === 'CARD' ? 'Card last 4 / approval code (optional)' : 'Payment reference (optional)'} value={reference} onChange={(e) => setReference(e.target.value)} />
        )}

        <Button size="lg" className="w-full" icon={CheckCircle2} onClick={checkout} loading={busy} disabled={!cart.length}>
          Complete sale · {money(bill.grandTotal)}
        </Button>
        <p className="hidden text-center text-[11px] text-ink-400 lg:block">
          Shortcuts: <kbd className="rounded bg-ink-100 px-1">/</kbd> search · <kbd className="rounded bg-ink-100 px-1">Enter</kbd> add by code · <kbd className="rounded bg-ink-100 px-1">F9</kbd> complete
        </p>
      </div>
    </div>
  );

  return (
    <div className="pb-20 lg:pb-0">
      <div className="mb-5 flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-900">New bill</h1>
          <p className="mt-1 text-sm text-ink-500">Search by product code or name. Stock is checked live.</p>
        </div>
        <Segmented
          className="lg:hidden"
          value={mobileTab}
          onChange={setMobileTab}
          options={[
            { value: 'products', label: 'Products' },
            { value: 'cart', label: `Bill (${cart.length})` },
          ]}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_420px]">
        <div className={cx(mobileTab !== 'products' && 'hidden lg:block')}>
          <div className="relative mb-4">
            <ScanLine className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-400" />
            <input
              ref={searchRef}
              autoFocus
              className="input h-14 rounded-2xl pl-12 text-base"
              placeholder="Scan / type product code (e.g. P5425) or name, then press Enter"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onSearchKey}
            />
            {searching && <Spinner className="absolute top-1/2 right-4 -translate-y-1/2" />}
          </div>

          {!results.length && !searching ? (
            <div className="card py-14 text-center text-sm text-ink-400">{q ? `No products match "${q}"` : 'No products in stock. Add products first.'}</div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {results.map((p) => {
                const inCart = cart.find((l) => l.product._id === p._id)?.quantity || 0;
                const left = p.quantity - inCart;
                return (
                  <button
                    key={p._id}
                    onClick={() => addToCart(p)}
                    disabled={left <= 0}
                    className={cx('card group relative overflow-hidden p-0 text-left transition', left > 0 ? 'hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md' : 'cursor-not-allowed opacity-50')}
                  >
                    <div className="relative aspect-[4/3] bg-ink-50">
                      {p.image ? <img src={fileUrl(p.image)} alt="" className="size-full object-cover" /> : <Shirt className="absolute top-1/2 left-1/2 size-8 -translate-1/2 text-ink-200" />}
                      {inCart > 0 && <span className="absolute top-2 right-2 grid size-6 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">{inCart}</span>}
                      <span className="absolute top-2 left-2 rounded-md bg-white/90 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ink-800">{p.code}</span>
                    </div>
                    <div className="p-3">
                      <p className="truncate text-sm font-medium text-ink-900">{p.name}</p>
                      <p className="truncate text-xs text-ink-400">
                        {p.size}
                        {p.color && ` · ${p.color}`}
                      </p>
                      <div className="mt-2 flex items-center justify-between">
                        <span className="num font-semibold text-ink-900">{money(p.sellingPrice)}</span>
                        <span className={cx('text-xs', left <= 0 ? 'text-red-600' : left <= p.lowStockThreshold ? 'text-amber-600' : 'text-ink-400')}>{left <= 0 ? 'Out' : `${left} left`}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className={cx(mobileTab !== 'cart' && 'hidden lg:block')}>{cartPanel}</div>
      </div>

      {/* Mobile sticky total bar */}
      {cart.length > 0 && mobileTab === 'products' && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-ink-100 bg-white p-3 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] lg:hidden">
          <Button size="lg" className="w-full" icon={ReceiptText} onClick={() => setMobileTab('cart')}>
            View bill · {bill.totalQuantity} pcs · {money(bill.grandTotal)}
          </Button>
        </div>
      )}

      <Modal
        open={Boolean(done)}
        onClose={() => setDone(null)}
        size={printFormat === 'a4' ? 'xl' : 'md'}
        title={
          <span className="flex items-center gap-2">
            <CheckCircle2 className="size-5 text-emerald-600" /> Sale completed
          </span>
        }
        subtitle={done && `Invoice ${done.invoiceNo} · ${money(done.grandTotal)}${done.changeReturned > 0 ? ` · Return change ${money(done.changeReturned)}` : ''}`}
        footer={
          <>
            <Button variant="outline" onClick={() => navigate(`/sales/${done._id}`)}>
              Open invoice
            </Button>
            <Button variant="outline" icon={Printer} onClick={() => printInvoice(printFormat)}>
              Print
            </Button>
            <Button onClick={() => setDone(null)}>New bill</Button>
          </>
        }
      >
        {done && (
          <>
            <div className="no-print mb-4 flex justify-center">
              <Segmented
                value={printFormat}
                onChange={setPrintFormat}
                options={[
                  { value: 'thermal', label: '80mm receipt' },
                  { value: 'a4', label: 'A4 invoice' },
                ]}
              />
            </div>
            <div className="rounded-xl bg-ink-50 p-3 sm:p-5">
              <div className="overflow-x-auto shadow-sm">{printFormat === 'a4' ? <A4Invoice sale={done} shop={settings} /> : <ThermalReceipt sale={done} shop={settings} />}</div>
            </div>
            <PrintPortal>{printFormat === 'a4' ? <A4Invoice sale={done} shop={settings} /> : <ThermalReceipt sale={done} shop={settings} />}</PrintPortal>
          </>
        )}
      </Modal>
    </div>
  );
}
