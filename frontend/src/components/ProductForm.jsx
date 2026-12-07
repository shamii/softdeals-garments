import { useEffect, useMemo, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { errorMessage, fileUrl, toFormData } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { SIZES, money } from '../utils/format';
import { Button, Field, Input, Modal, Select, Textarea } from './ui';

const EMPTY = { name: '', category: '', brand: '', size: 'M', color: '', purchasePrice: '', sellingPrice: '', discount: 0, quantity: 0, lowStockThreshold: '', description: '' };

export default function ProductForm({ open, onClose, product, categories = [], onSaved }) {
  const { settings } = useAuth();
  const editing = Boolean(product);
  const [form, setForm] = useState(EMPTY);
  const [image, setImage] = useState(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(product ? { ...EMPTY, ...product } : { ...EMPTY, lowStockThreshold: settings?.defaultLowStockThreshold ?? 5 });
    setImage(null);
    setRemoveImage(false);
    setErrors({});
  }, [open, product, settings]);

  const preview = useMemo(() => (image ? URL.createObjectURL(image) : !removeImage && product?.image ? fileUrl(product.image) : ''), [image, removeImage, product]);
  useEffect(() => () => image && URL.revokeObjectURL(preview), [image, preview]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const margin = Number(form.sellingPrice) - Number(form.purchasePrice);

  const validate = () => {
    const e = {};
    if (form.name.trim().length < 2) e.name = 'Enter a product name';
    if (!form.category.trim()) e.category = 'Category is required';
    if (form.purchasePrice === '' || Number(form.purchasePrice) < 0) e.purchasePrice = 'Enter a valid purchase price';
    if (form.sellingPrice === '' || Number(form.sellingPrice) < 0) e.sellingPrice = 'Enter a valid selling price';
    if (Number(form.discount) < 0 || Number(form.discount) > 100) e.discount = '0 to 100';
    if (!editing && (!Number.isInteger(Number(form.quantity)) || Number(form.quantity) < 0)) e.quantity = 'Whole number, 0 or more';
    setErrors(e);
    return !Object.keys(e).length;
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setBusy(true);
    const payload = {
      name: form.name.trim(),
      category: form.category.trim(),
      brand: form.brand?.trim() || '',
      size: form.size,
      color: form.color?.trim() || '',
      purchasePrice: form.purchasePrice,
      sellingPrice: form.sellingPrice,
      discount: form.discount || 0,
      lowStockThreshold: form.lowStockThreshold === '' ? undefined : form.lowStockThreshold,
      description: form.description?.trim() || '',
      ...(editing ? { removeImage: removeImage && !image ? 'true' : undefined } : { quantity: form.quantity || 0 }),
      image: image || undefined,
    };
    try {
      const fd = toFormData(payload);
      const res = editing ? await api.put(`/products/${product._id}`, fd) : await api.post('/products', fd);
      toast.success(res.data.message);
      onSaved?.(res.data.data);
      onClose();
    } catch (err) {
      const details = err.response?.data?.details;
      if (details) setErrors(Object.fromEntries(details.map((d) => [d.field, d.message])));
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={editing ? `Edit ${product.code}` : 'Add new product'}
      subtitle={editing ? 'Product code is permanent. Change stock from the Inventory page.' : 'A unique product code (e.g. P5425) is generated automatically.'}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="product-form" loading={busy}>
            {editing ? 'Save changes' : 'Add product'}
          </Button>
        </>
      }
    >
      <form id="product-form" onSubmit={submit} className="grid gap-5 md:grid-cols-[180px_1fr]">
        <div>
          <span className="label">Product image</span>
          <label className="group relative grid aspect-square cursor-pointer place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-ink-200 bg-ink-50 text-ink-400 transition hover:border-brand-300">
            {preview ? <img src={preview} alt="" className="absolute inset-0 size-full object-cover" /> : (
              <span className="flex flex-col items-center gap-1 text-xs">
                <ImagePlus className="size-6" /> Upload image
              </span>
            )}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f && f.size > 2 * 1024 * 1024) return toast.error('Image must be under 2 MB');
                setImage(f || null);
              }}
            />
          </label>
          {preview && (
            <button type="button" className="mt-2 inline-flex items-center gap-1 text-xs text-red-600 hover:underline" onClick={() => (setImage(null), setRemoveImage(true))}>
              <Trash2 className="size-3" /> Remove image
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Product name *" error={errors.name} className="col-span-2">
            <Input value={form.name} onChange={set('name')} placeholder="e.g. Denim Slim Fit Jeans" autoFocus />
          </Field>
          <Field label="Category *" error={errors.category}>
            <Input value={form.category} onChange={set('category')} list="category-list" placeholder="e.g. Jeans" />
            <datalist id="category-list">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <Field label="Brand" error={errors.brand}>
            <Input value={form.brand} onChange={set('brand')} placeholder="e.g. Levi's" />
          </Field>
          <Field label="Size *" error={errors.size}>
            <Select value={form.size} onChange={set('size')}>
              {SIZES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </Field>
          <Field label="Color" error={errors.color}>
            <Input value={form.color} onChange={set('color')} placeholder="e.g. Indigo" />
          </Field>
          <Field label="Purchase price (₹) *" error={errors.purchasePrice}>
            <Input type="number" step="0.01" min="0" value={form.purchasePrice} onChange={set('purchasePrice')} placeholder="0.00" />
          </Field>
          <Field
            label="Selling price (₹) *"
            error={errors.sellingPrice}
            hint={form.sellingPrice !== '' && form.purchasePrice !== '' ? `Margin ${money(margin)}${margin < 0 ? ' (below cost!)' : ''}` : undefined}
          >
            <Input type="number" step="0.01" min="0" value={form.sellingPrice} onChange={set('sellingPrice')} placeholder="0.00" />
          </Field>
          <Field label="Default discount (%)" error={errors.discount} hint="Pre-filled when billing">
            <Input type="number" step="0.01" min="0" max="100" value={form.discount} onChange={set('discount')} />
          </Field>
          {!editing ? (
            <Field label="Opening stock" error={errors.quantity}>
              <Input type="number" min="0" step="1" value={form.quantity} onChange={set('quantity')} />
            </Field>
          ) : (
            <Field label="Current stock" hint="Use Inventory → Restock / Adjust">
              <Input value={product.quantity} disabled />
            </Field>
          )}
          <Field label="Low-stock alert at" error={errors.lowStockThreshold}>
            <Input type="number" min="0" step="1" value={form.lowStockThreshold} onChange={set('lowStockThreshold')} />
          </Field>
          <Field label="Description" error={errors.description} className="col-span-2">
            <Textarea value={form.description} onChange={set('description')} placeholder="Fabric, fit, care instructions…" />
          </Field>
        </div>
      </form>
    </Modal>
  );
}
