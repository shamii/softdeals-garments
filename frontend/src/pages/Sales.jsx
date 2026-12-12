import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarDays, ReceiptText, X } from 'lucide-react';
import { useApi, useDebounce } from '../hooks';
import { Badge, Button, EmptyState, ErrorState, Loading, PageHeader, Pagination, SearchInput, Segmented, Select } from '../components/ui';
import { PAYMENT_LABELS, date, isoDate, money, number, time } from '../utils/format';

const PRESETS = {
  today: () => [isoDate(), isoDate()],
  week: () => [isoDate(new Date(Date.now() - 6 * 86400000)), isoDate()],
  month: () => {
    const n = new Date();
    return [isoDate(new Date(n.getFullYear(), n.getMonth(), 1)), isoDate()];
  },
};
const PRESET_OPTIONS = [
  { value: 'all', label: 'All time' },
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'Last 7 days' },
  { value: 'month', label: 'This month' },
];

export default function Sales() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebounce(search);
  const { data, meta, loading, error, reload } = useApi('/sales', { search: q, from, to, status, paymentMethod, page, limit: 20 });

  const preset = (k) => {
    const [f, t] = PRESETS[k]();
    setFrom(f);
    setTo(t);
    setPage(1);
  };
  const filtered = q || from || to || status || paymentMethod;
  // Which quick range matches the chosen dates ('' = a custom range).
  const activePreset = !from && !to ? 'all' : Object.keys(PRESETS).find((k) => PRESETS[k]().join() === [from, to].join()) || '';

  return (
    <div>
      <PageHeader title="Sales & invoices" subtitle="Every bill, searchable and printable" actions={<Button icon={ReceiptText} onClick={() => navigate('/pos')}>New bill</Button>} />

      <div className="card">
        <div className="space-y-3 border-b border-ink-100 p-4">
          {/* Row 1: search + filters */}
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <SearchInput value={search} onChange={(v) => (setSearch(v), setPage(1))} placeholder="Search invoice no, customer, mobile or product code" className="min-w-0 flex-1" />
            <div className="grid grid-cols-2 gap-3 md:flex">
              <Select value={paymentMethod} onChange={(e) => (setPaymentMethod(e.target.value), setPage(1))} className="md:w-40" aria-label="Payment method">
                <option value="">All payments</option>
                {Object.entries(PAYMENT_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
              <Select value={status} onChange={(e) => (setStatus(e.target.value), setPage(1))} className="md:w-40" aria-label="Status">
                <option value="">All status</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </Select>
            </div>
          </div>

          {/* Row 2: date range */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <Segmented value={activePreset} onChange={(k) => (k === 'all' ? (setFrom(''), setTo(''), setPage(1)) : preset(k))} options={PRESET_OPTIONS} className="self-start overflow-x-auto" />
            <div className="flex items-center gap-2 rounded-xl border border-ink-100 bg-white py-1 pr-1 pl-3 sm:self-start">
              <CalendarDays className="size-4 shrink-0 text-ink-400" />
              <input type="date" value={from} max={to || undefined} onChange={(e) => (setFrom(e.target.value), setPage(1))} className="h-9 min-w-0 rounded-lg px-2 text-sm text-ink-800 outline-none hover:bg-ink-50 focus:bg-ink-50" aria-label="From date" />
              <ArrowRight className="size-4 shrink-0 text-ink-300" />
              <input type="date" value={to} min={from || undefined} onChange={(e) => (setTo(e.target.value), setPage(1))} className="h-9 min-w-0 rounded-lg px-2 text-sm text-ink-800 outline-none hover:bg-ink-50 focus:bg-ink-50" aria-label="To date" />
            </div>
            {filtered && (
              <Button variant="ghost" size="sm" icon={X} className="self-start lg:ml-auto lg:self-center" onClick={() => (setSearch(''), setFrom(''), setTo(''), setStatus(''), setPaymentMethod(''), setPage(1))}>
                Clear filters
              </Button>
            )}
          </div>
        </div>

        {meta && (
          <div className="flex flex-wrap gap-x-8 gap-y-1 border-b border-ink-100 px-5 py-3 text-sm">
            <span className="text-ink-500">
              Bills: <b className="num text-ink-900">{number(meta.total)}</b>
            </span>
            <span className="text-ink-500">
              Revenue (completed): <b className="num text-ink-900">{money(meta.revenue)}</b>
            </span>
          </div>
        )}

        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : loading && !data ? (
          <Loading />
        ) : !data?.length ? (
          <EmptyState icon={ReceiptText} title={filtered ? 'No invoices match' : 'No sales yet'} text={filtered ? 'Try different filters.' : 'Create your first bill in the POS.'} />
        ) : (
          <div className={`overflow-x-auto p-3 ${loading ? 'opacity-60' : ''}`}>
            <table className="table-base">
              <thead>
                <tr>
                  <th>Invoice no</th>
                  <th>Date</th>
                  <th>Customer</th>
                  <th className="text-right">Items</th>
                  <th>Payment</th>
                  <th className="text-right">Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.map((s) => (
                  <tr key={s._id} className="cursor-pointer hover:[&>td]:bg-brand-100/50" onClick={() => navigate(`/sales/${s._id}`)}>
                    <td className="font-mono text-xs font-semibold">{s.invoiceNo}</td>
                    <td className="whitespace-nowrap text-ink-600">
                      {date(s.createdAt)} <span className="text-xs text-ink-400">{time(s.createdAt)}</span>
                    </td>
                    <td>
                      <p className="text-ink-800">{s.customerName || 'Walk-in'}</p>
                      {s.customerMobile && <p className="text-xs text-ink-400">{s.customerMobile}</p>}
                    </td>
                    <td className="num text-right">{s.totalQuantity}</td>
                    <td className="text-ink-600">{PAYMENT_LABELS[s.paymentMethod]}</td>
                    <td className={`num text-right font-medium ${s.status === 'CANCELLED' ? 'text-ink-400 line-through' : ''}`}>{money(s.grandTotal)}</td>
                    <td>{s.status === 'COMPLETED' ? <Badge color="green" dot>Completed</Badge> : <Badge color="red" dot>Cancelled</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination meta={meta} onPage={setPage} />
      </div>
    </div>
  );
}
