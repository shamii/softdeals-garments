import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertTriangle, Boxes, History, IndianRupee, PackageX, SlidersHorizontal, Warehouse } from 'lucide-react';
import { useApi, useDebounce } from '../hooks';
import { useAuth } from '../context/AuthContext';
import { StockModal } from '../components/StockModals';
import { Badge, Button, EmptyState, ErrorState, Input, Loading, PageHeader, Pagination, SearchInput, Segmented, Select, StatCard, StockBadge } from '../components/ui';
import { MOVEMENT_LABELS, dateTime, money0, number } from '../utils/format';

const MOVE_COLOR = { INITIAL: 'blue', RESTOCK: 'green', SALE: 'gray', SALE_CANCEL: 'amber', ADJUSTMENT_IN: 'green', ADJUSTMENT_OUT: 'red' };

function StockTable({ stockFilter, onAction, isAdmin }) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebounce(search);
  const { data, meta, loading, error, reload } = useApi('/products', { search: q, stock: stockFilter, sort: 'stock_asc', page, limit: 20 });

  return (
    <>
      <div className="border-b border-ink-100 p-4">
        <SearchInput value={search} onChange={(v) => (setSearch(v), setPage(1))} placeholder="Search product name or code" className="sm:w-96" />
      </div>
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading && !data ? (
        <Loading />
      ) : !data?.length ? (
        <EmptyState icon={Boxes} title={stockFilter === 'low' ? 'No low-stock items' : stockFilter === 'out' ? 'Nothing is out of stock' : 'No products found'} />
      ) : (
        <div className="overflow-x-auto p-3">
          <table className="table-base">
            <thead>
              <tr>
                <th>Product</th>
                <th>Code</th>
                <th>Size / Color</th>
                <th className="text-right">In stock</th>
                <th className="text-right">Alert at</th>
                <th>Status</th>
                {isAdmin && <th className="text-right">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {data.map((p) => (
                <tr key={p._id}>
                  <td>
                    <p className="font-medium text-ink-900">{p.name}</p>
                    <p className="text-xs text-ink-400">{p.category}</p>
                  </td>
                  <td className="font-mono text-xs font-semibold">{p.code}</td>
                  <td className="text-ink-600">
                    {p.size}
                    {p.color && ` · ${p.color}`}
                  </td>
                  <td className="num text-right text-base font-semibold">{p.quantity}</td>
                  <td className="num text-right text-ink-400">{p.lowStockThreshold}</td>
                  <td>
                    <StockBadge quantity={p.quantity} threshold={p.lowStockThreshold} />
                  </td>
                  {isAdmin && (
                    <td>
                      <div className="flex justify-end gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => onAction(p, 'restock', reload)}>
                          + Restock
                        </Button>
                        <Button size="sm" variant="ghost" icon={SlidersHorizontal} onClick={() => onAction(p, 'adjust', reload)}>
                          Adjust
                        </Button>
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
    </>
  );
}

function MovementTable() {
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebounce(search);
  const { data, meta, loading, error, reload } = useApi('/inventory/movements', { search: q, type, from, to, page, limit: 25 });

  return (
    <>
      <div className="flex flex-col gap-3 border-b border-ink-100 p-4 lg:flex-row lg:items-center">
        <SearchInput value={search} onChange={(v) => (setSearch(v), setPage(1))} placeholder="Product, code or invoice no" className="lg:w-80" />
        <Select value={type} onChange={(e) => (setType(e.target.value), setPage(1))} className="lg:w-48">
          <option value="">All movement types</option>
          {Object.entries(MOVEMENT_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <div className="flex items-center gap-2">
          <Input type="date" value={from} onChange={(e) => (setFrom(e.target.value), setPage(1))} className="w-40" aria-label="From" />
          <span className="text-ink-400">to</span>
          <Input type="date" value={to} onChange={(e) => (setTo(e.target.value), setPage(1))} className="w-40" aria-label="To" />
        </div>
      </div>
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading && !data ? (
        <Loading />
      ) : !data?.length ? (
        <EmptyState icon={History} title="No stock movements found" />
      ) : (
        <div className="overflow-x-auto p-3">
          <table className="table-base">
            <thead>
              <tr>
                <th>Date</th>
                <th>Product</th>
                <th>Type</th>
                <th className="text-right">Change</th>
                <th className="text-right">Before → After</th>
                <th>Reference / Note</th>
                <th>By</th>
              </tr>
            </thead>
            <tbody>
              {data.map((m) => (
                <tr key={m._id}>
                  <td className="text-xs whitespace-nowrap text-ink-500">{dateTime(m.createdAt)}</td>
                  <td>
                    <p className="text-ink-900">{m.productName}</p>
                    <p className="font-mono text-xs text-ink-400">{m.productCode}</p>
                  </td>
                  <td>
                    <Badge color={MOVE_COLOR[m.type]}>{MOVEMENT_LABELS[m.type]}</Badge>
                  </td>
                  <td className={`num text-right font-semibold ${m.quantity > 0 ? 'text-emerald-700' : 'text-red-600'}`}>{m.quantity > 0 ? `+${m.quantity}` : m.quantity}</td>
                  <td className="num text-right whitespace-nowrap text-ink-500">
                    {m.before} → <b className="text-ink-800">{m.after}</b>
                  </td>
                  <td className="max-w-64 text-xs text-ink-600">
                    {m.reference && <span className="font-mono font-medium">{m.reference} </span>}
                    {m.note}
                  </td>
                  <td className="text-xs text-ink-500">{m.performedBy?.name || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination meta={meta} onPage={setPage} />
    </>
  );
}

export default function Inventory() {
  const { isAdmin } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'all';
  const { data: summary, reload: reloadSummary } = useApi('/inventory/summary');
  const [modal, setModal] = useState(null); // { product, mode, reload }

  const onAction = (product, mode, reload) => setModal({ product, mode, reload });

  return (
    <div>
      <PageHeader title="Inventory" subtitle="Stock levels, restocking, adjustments and full movement history" />

      {summary && (
        <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <StatCard icon={Warehouse} tone="brand" label="Units in stock" value={number(summary.units)} footnote={`${number(summary.products)} products`} />
          <StatCard icon={IndianRupee} tone="teal" label="Stock value (cost)" value={money0(summary.costValue)} footnote={`Retail value ${money0(summary.retailValue)}`} />
          <StatCard icon={AlertTriangle} tone="amber" label="Low stock" value={number(summary.lowStock)} onClick={() => setParams({ tab: 'low' })} footnote="At or below alert level" />
          <StatCard icon={PackageX} tone="red" label="Out of stock" value={number(summary.outOfStock)} onClick={() => setParams({ tab: 'out' })} footnote="Cannot be sold" />
        </div>
      )}

      <div className="card">
        <div className="border-b border-ink-100 px-4 pt-4 pb-3">
          <Segmented
            value={tab}
            onChange={(v) => setParams({ tab: v })}
            options={[
              { value: 'all', label: 'All stock' },
              { value: 'low', label: 'Low stock' },
              { value: 'out', label: 'Out of stock' },
              { value: 'history', label: 'Stock history' },
            ]}
          />
        </div>
        {tab === 'history' ? <MovementTable /> : <StockTable key={tab} stockFilter={tab === 'all' ? '' : tab} onAction={onAction} isAdmin={isAdmin} />}
      </div>

      <StockModal
        open={Boolean(modal)}
        onClose={() => setModal(null)}
        product={modal?.product}
        mode={modal?.mode}
        onSaved={() => {
          modal?.reload?.();
          reloadSummary();
        }}
      />
    </div>
  );
}
