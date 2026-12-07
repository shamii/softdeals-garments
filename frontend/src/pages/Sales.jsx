import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ReceiptText, X } from 'lucide-react';
import { useApi, useDebounce } from '../hooks';
import { Badge, Button, EmptyState, ErrorState, Input, Loading, PageHeader, Pagination, SearchInput, Select } from '../components/ui';
import { PAYMENT_LABELS, date, isoDate, money, number, time } from '../utils/format';

const PRESETS = {
  today: () => [isoDate(), isoDate()],
  week: () => [isoDate(new Date(Date.now() - 6 * 86400000)), isoDate()],
  month: () => {
    const n = new Date();
    return [isoDate(new Date(n.getFullYear(), n.getMonth(), 1)), isoDate()];
  },
};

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

  return (
    <div>
      <PageHeader title="Sales & invoices" subtitle="Every bill, searchable and printable" actions={<Button icon={ReceiptText} onClick={() => navigate('/pos')}>New bill</Button>} />

      <div className="card">
        <div className="flex flex-col gap-3 border-b border-ink-100 p-4 xl:flex-row xl:items-center">
          <SearchInput value={search} onChange={(v) => (setSearch(v), setPage(1))} placeholder="Invoice no, customer, mobile or product code" className="xl:w-80" />
          <div className="flex flex-wrap items-center gap-2">
            <Input type="date" value={from} max={to || undefined} onChange={(e) => (setFrom(e.target.value), setPage(1))} className="w-40" aria-label="From date" />
            <span className="text-ink-400">to</span>
            <Input type="date" value={to} min={from || undefined} onChange={(e) => (setTo(e.target.value), setPage(1))} className="w-40" aria-label="To date" />
            {['today', 'week', 'month'].map((k) => (
              <Button key={k} size="sm" variant="ghost" onClick={() => preset(k)}>
                {{ today: 'Today', week: '7 days', month: 'This month' }[k]}
              </Button>
            ))}
          </div>
          <div className="flex gap-2 xl:ml-auto">
            <Select value={paymentMethod} onChange={(e) => (setPaymentMethod(e.target.value), setPage(1))} className="w-36">
              <option value="">All payments</option>
              {Object.entries(PAYMENT_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
            <Select value={status} onChange={(e) => (setStatus(e.target.value), setPage(1))} className="w-36">
              <option value="">All status</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </Select>
            {filtered && (
              <Button variant="ghost" size="md" icon={X} onClick={() => (setSearch(''), setFrom(''), setTo(''), setStatus(''), setPaymentMethod(''), setPage(1))}>
                Clear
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
