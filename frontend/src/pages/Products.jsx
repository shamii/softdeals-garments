import { useState } from 'react';
import { Boxes, Download, IndianRupee, Pencil, Percent, Plus, Shirt, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { errorMessage, fileUrl } from '../api/client';
import { useApi, useDebounce } from '../hooks';
import { useAuth } from '../context/AuthContext';
import ProductForm from '../components/ProductForm';
import { PriceModal, StockModal } from '../components/StockModals';
import { Button, ConfirmDialog, EmptyState, ErrorState, IconButton, Input, Loading, PageHeader, Pagination, SearchInput, Segmented, Select, StockBadge } from '../components/ui';
import { SIZES, money } from '../utils/format';

function exportCsv(rows) {
  const head = ['Code', 'Name', 'Category', 'Brand', 'Size', 'Color', 'Purchase Price', 'Selling Price', 'Discount %', 'Stock'];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [head, ...rows.map((p) => [p.code, p.name, p.category, p.brand, p.size, p.color, p.purchasePrice, p.sellingPrice, p.discount, p.quantity])].map((r) => r.map(esc).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }));
  Object.assign(document.createElement('a'), { href: url, download: `products-${new Date().toISOString().slice(0, 10)}.csv` }).click();
  URL.revokeObjectURL(url);
}

export default function Products() {
  const { isAdmin } = useAuth();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [size, setSize] = useState('');
  const [stock, setStock] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const q = useDebounce(search);

  const { data, meta, loading, error, reload } = useApi('/products', { search: q, category, size, stock, sort, page, limit: 15 });
  const { data: categories, reload: reloadCats } = useApi('/products/categories');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [priceFor, setPriceFor] = useState(null);
  const [stockFor, setStockFor] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [bulkPercent, setBulkPercent] = useState('');
  const [bulkConfirm, setBulkConfirm] = useState(false);
  const bulkValue = Number(bulkPercent);
  const bulkValid = bulkPercent.trim() !== '' && Number.isFinite(bulkValue) && bulkValue !== 0 && bulkValue >= -90 && bulkValue <= 500;

  const refresh = () => {
    reload();
    reloadCats();
  };
  const resetPage = (fn) => (v) => {
    fn(v);
    setPage(1);
  };

  const remove = async () => {
    try {
      const res = await api.delete(`/products/${deleting._id}`);
      toast.success(res.data.message);
      setDeleting(null);
      refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const applyBulkPrice = async () => {
    try {
      const res = await api.post('/products/bulk-price', { percent: bulkValue });
      toast.success(res.data.message);
      setBulkConfirm(false);
      setBulkPercent('');
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const exportAll = async () => {
    try {
      const res = await api.get('/products', { params: { search: q || undefined, category: category || undefined, size: size || undefined, stock: stock || undefined, sort, limit: 200 } });
      exportCsv(res.data.data);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div>
      <PageHeader
        title="Products"
        subtitle="Manage your catalogue, pricing and availability"
        actions={
          <>
            <Button variant="outline" icon={Download} onClick={exportAll}>
              Export
            </Button>
            {isAdmin && (
              <Button variant="brand" icon={Plus} onClick={() => (setEditing(null), setFormOpen(true))}>
                Add product
              </Button>
            )}
          </>
        }
      />

      {isAdmin && (
        <div className="card mb-4 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-ink-100 text-ink-600">
              <Percent className="size-4" />
            </span>
            <div>
              <p className="font-medium text-ink-900">Change all selling prices</p>
              <p className="text-xs text-ink-400">Applies to every product. Use a negative value to decrease. Existing invoices are not affected.</p>
            </div>
          </div>
          <form
            className="flex items-center gap-2 sm:ml-auto"
            onSubmit={(e) => {
              e.preventDefault();
              if (bulkValid) setBulkConfirm(true);
            }}
          >
            <div className="relative">
              <Input
                type="number"
                step="0.01"
                min="-90"
                max="500"
                value={bulkPercent}
                onChange={(e) => setBulkPercent(e.target.value)}
                placeholder="e.g. 5"
                aria-label="Percentage change"
                className="w-32 pr-8"
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-ink-400">%</span>
            </div>
            <Button type="submit" variant="brand" disabled={!bulkValid}>
              Apply to all
            </Button>
          </form>
        </div>
      )}

      <div className="card">
        <div className="flex flex-col gap-3 border-b border-ink-100 p-4 lg:flex-row lg:items-center">
          <SearchInput value={search} onChange={resetPage(setSearch)} placeholder="Search by product name, code (P5425), brand or color" className="lg:w-96" />
          <div className="grid grid-cols-3 gap-2 lg:flex">
            <Select value={category} onChange={(e) => resetPage(setCategory)(e.target.value)} className="lg:w-44">
              <option value="">All categories</option>
              {(categories || []).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
            <Select value={size} onChange={(e) => resetPage(setSize)(e.target.value)} className="lg:w-32">
              <option value="">All sizes</option>
              {SIZES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
            <Select value={sort} onChange={(e) => setSort(e.target.value)} className="lg:w-44">
              <option value="newest">Newest first</option>
              <option value="name">Name A–Z</option>
              <option value="code">Product code</option>
              <option value="price_asc">Price: low to high</option>
              <option value="price_desc">Price: high to low</option>
              <option value="stock_asc">Stock: low to high</option>
              <option value="stock_desc">Stock: high to low</option>
            </Select>
          </div>
          <Segmented
            className="lg:ml-auto"
            value={stock}
            onChange={resetPage(setStock)}
            options={[
              { value: '', label: 'All' },
              { value: 'in', label: 'In stock' },
              { value: 'low', label: 'Low' },
              { value: 'out', label: 'Out' },
            ]}
          />
        </div>

        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : loading && !data ? (
          <Loading />
        ) : !data?.length ? (
          <EmptyState
            icon={Shirt}
            title={q || category || size || stock ? 'No products match your filters' : 'No products yet'}
            text={q || category || size || stock ? 'Try a different search or clear the filters.' : 'Add your first product to start billing.'}
            action={isAdmin && !q && <Button icon={Plus} onClick={() => setFormOpen(true)}>Add product</Button>}
          />
        ) : (
          <div className={`overflow-x-auto p-3 transition-opacity ${loading ? 'opacity-60' : ''}`}>
            <table className="table-base">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Code</th>
                  <th>Category</th>
                  <th>Size / Color</th>
                  <th className="text-right">Purchase</th>
                  <th className="text-right">Selling</th>
                  <th>Stock</th>
                  {isAdmin && <th className="text-right">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {data.map((p) => (
                  <tr key={p._id}>
                    <td>
                      <div className="flex min-w-48 items-center gap-3">
                        {p.image ? (
                          <img src={fileUrl(p.image)} alt="" className="size-10 rounded-lg object-cover" />
                        ) : (
                          <span className="grid size-10 place-items-center rounded-lg bg-ink-100 text-ink-400">
                            <Shirt className="size-4" />
                          </span>
                        )}
                        <div>
                          <p className="font-medium text-ink-900">{p.name}</p>
                          <p className="text-xs text-ink-400">{p.brand || '—'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="font-mono text-xs font-semibold">{p.code}</td>
                    <td className="text-ink-600">{p.category}</td>
                    <td className="whitespace-nowrap text-ink-600">
                      {p.size}
                      {p.color && <span className="text-ink-400"> · {p.color}</span>}
                    </td>
                    <td className="num text-right text-ink-500">{money(p.purchasePrice)}</td>
                    <td className="num text-right">
                      <p className="font-medium">{money(p.sellingPrice)}</p>
                      {p.discount > 0 && <p className="text-xs text-emerald-700">{p.discount}% off</p>}
                    </td>
                    <td>
                      <StockBadge quantity={p.quantity} threshold={p.lowStockThreshold} />
                    </td>
                    {isAdmin && (
                      <td>
                        <div className="flex justify-end gap-0.5">
                          <IconButton icon={Pencil} label="Edit product" onClick={() => (setEditing(p), setFormOpen(true))} />
                          <IconButton icon={IndianRupee} label="Update prices" onClick={() => setPriceFor(p)} />
                          <IconButton icon={Boxes} label="Update stock" onClick={() => setStockFor(p)} />
                          <IconButton icon={Trash2} label="Remove product" className="hover:bg-red-50 hover:text-red-600" onClick={() => setDeleting(p)} />
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination meta={meta} onPage={setPage} />
      </div>

      <ProductForm open={formOpen} onClose={() => setFormOpen(false)} product={editing} categories={categories || []} onSaved={refresh} />
      <PriceModal open={Boolean(priceFor)} onClose={() => setPriceFor(null)} product={priceFor} onSaved={reload} />
      <StockModal open={Boolean(stockFor)} onClose={() => setStockFor(null)} product={stockFor} onSaved={reload} />
      <ConfirmDialog
        open={bulkConfirm}
        onClose={() => setBulkConfirm(false)}
        onConfirm={applyBulkPrice}
        title={`${bulkValue > 0 ? 'Increase' : 'Decrease'} all prices by ${Math.abs(bulkValue)}%?`}
        confirmLabel="Apply to all products"
        danger={false}
        message={
          <>
            <p>
              The selling price of <b className="text-ink-900">every product</b> will be {bulkValue > 0 ? 'increased' : 'decreased'} by <b className="text-ink-900">{Math.abs(bulkValue)}%</b>.
              For example, {money(1000)} becomes {money(Math.round(1000 * (1 + bulkValue / 100) * 100) / 100)}.
            </p>
            <p className="mt-2">Purchase prices and discounts are unchanged. Each change is recorded in the product's price history, and existing invoices are not affected.</p>
          </>
        }
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
        title="Remove product?"
        confirmLabel="Remove product"
        message={
          deleting && (
            <>
              <p>
                <b className="text-ink-900">{deleting.name}</b> (<span className="font-mono">{deleting.code}</span>) will be removed from the catalogue and the POS.
              </p>
              <p className="mt-2">Past invoices and stock history are kept, and the code {deleting.code} will never be reused.</p>
            </>
          )
        }
      />
    </div>
  );
}
