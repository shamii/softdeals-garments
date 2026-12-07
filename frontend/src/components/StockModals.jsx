import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api, { errorMessage } from '../api/client';
import { money } from '../utils/format';
import { Button, Field, Input, Modal, Segmented, Textarea } from './ui';

function ProductSummary({ product }) {
  return (
    <div className="mb-4 flex items-center justify-between rounded-xl bg-ink-50 px-4 py-3 text-sm">
      <div>
        <p className="font-medium text-ink-900">{product.name}</p>
        <p className="text-xs text-ink-500">
          <span className="font-mono">{product.code}</span> · {product.size} {product.color && `· ${product.color}`}
        </p>
      </div>
      <div className="text-right">
        <p className="text-xs text-ink-400">In stock</p>
        <p className="num text-lg font-semibold text-ink-900">{product.quantity}</p>
      </div>
    </div>
  );
}

/** mode: 'restock' (add new inventory) | 'adjust' (manual correction) */
export function StockModal({ open, onClose, product, mode = 'restock', onSaved }) {
  const [tab, setTab] = useState(mode);
  const [qty, setQty] = useState('');
  const [direction, setDirection] = useState('OUT');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setTab(mode);
      setQty('');
      setNote('');
      setDirection('OUT');
      setPurchasePrice(product?.purchasePrice ?? '');
    }
  }, [open, mode, product]);

  if (!product) return null;
  const n = parseInt(qty, 10) || 0;
  const after = tab === 'restock' || direction === 'IN' ? product.quantity + n : product.quantity - n;
  const invalid = n < 1 || after < 0 || (tab === 'adjust' && note.trim().length < 3);

  const submit = async (e) => {
    e.preventDefault();
    if (invalid) return;
    setBusy(true);
    try {
      const res =
        tab === 'restock'
          ? await api.post(`/inventory/${product._id}/restock`, {
              quantity: n,
              note: note.trim() || undefined,
              purchasePrice: purchasePrice !== '' && Number(purchasePrice) !== product.purchasePrice ? Number(purchasePrice) : undefined,
            })
          : await api.post(`/inventory/${product._id}/adjust`, { direction, quantity: n, reason: note.trim() });
      toast.success(res.data.message);
      onSaved?.(res.data.data);
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Update stock"
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="stock-form" loading={busy} disabled={invalid}>
            {tab === 'restock' ? 'Add stock' : 'Save adjustment'}
          </Button>
        </>
      }
    >
      <form id="stock-form" onSubmit={submit} className="space-y-4">
        <Segmented
          value={tab}
          onChange={setTab}
          className="w-full [&>button]:flex-1"
          options={[
            { value: 'restock', label: 'Restock (new inventory)' },
            { value: 'adjust', label: 'Adjustment' },
          ]}
        />
        <ProductSummary product={product} />
        {tab === 'adjust' && (
          <Segmented
            value={direction}
            onChange={setDirection}
            options={[
              { value: 'OUT', label: '− Remove (damaged, lost…)' },
              { value: 'IN', label: '+ Add (found, returned…)' },
            ]}
          />
        )}
        <div className="grid grid-cols-2 gap-4">
          <Field label="Quantity" error={after < 0 ? `Only ${product.quantity} in stock` : undefined}>
            <Input type="number" min="1" step="1" value={qty} onChange={(e) => setQty(e.target.value)} autoFocus placeholder="0" />
          </Field>
          <Field label="Stock after">
            <Input value={n ? after : product.quantity} disabled />
          </Field>
        </div>
        {tab === 'restock' && (
          <Field label="Purchase price per unit (₹)" hint={`Current: ${money(product.purchasePrice)}. Change it if the supplier price changed.`}>
            <Input type="number" min="0" step="0.01" value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} />
          </Field>
        )}
        <Field label={tab === 'adjust' ? 'Reason *' : 'Note'}>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={tab === 'adjust' ? 'e.g. 2 pieces damaged in storage' : 'e.g. Supplier invoice #1234'} />
        </Field>
      </form>
    </Modal>
  );
}

export function PriceModal({ open, onClose, product, onSaved }) {
  const [form, setForm] = useState({ purchasePrice: '', sellingPrice: '', discount: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open && product) setForm({ purchasePrice: product.purchasePrice, sellingPrice: product.sellingPrice, discount: product.discount });
  }, [open, product]);
  if (!product) return null;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.patch(`/products/${product._id}/price`, {
        purchasePrice: Number(form.purchasePrice),
        sellingPrice: Number(form.sellingPrice),
        discount: Number(form.discount) || 0,
      });
      toast.success(res.data.message);
      onSaved?.(res.data.data);
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const margin = Number(form.sellingPrice) - Number(form.purchasePrice);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Update prices"
      subtitle="Old invoices keep the price they were billed at."
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="price-form" loading={busy}>
            Save prices
          </Button>
        </>
      }
    >
      <form id="price-form" onSubmit={submit} className="space-y-4">
        <ProductSummary product={product} />
        <div className="grid grid-cols-2 gap-4">
          <Field label="Purchase price (₹)">
            <Input type="number" min="0" step="0.01" required value={form.purchasePrice} onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })} />
          </Field>
          <Field label="Selling price (₹)" hint={`Margin ${money(margin)}`}>
            <Input type="number" min="0" step="0.01" required value={form.sellingPrice} onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })} />
          </Field>
          <Field label="Default discount (%)">
            <Input type="number" min="0" max="100" step="0.01" value={form.discount} onChange={(e) => setForm({ ...form, discount: e.target.value })} />
          </Field>
        </div>
      </form>
    </Modal>
  );
}
