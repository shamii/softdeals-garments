import { useState } from 'react';
import { Ban, Download, IndianRupee, Percent, ReceiptText, ShoppingBag, TrendingUp } from 'lucide-react';
import { useApi } from '../hooks';
import { RevenueBars, ShareBars } from '../components/SalesChart';
import { Button, Card, EmptyState, ErrorState, Input, Loading, PageHeader, Segmented, StatCard } from '../components/ui';
import { PAYMENT_LABELS, money, money0, number } from '../utils/format';

const LABEL = {
  daily: (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
  weekly: (d) => `Wk of ${new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`,
  monthly: (d) => new Date(d).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }),
};

function downloadCsv(rows, period) {
  const head = ['Period', 'Bills', 'Items', 'Gross', 'Discount', 'GST', 'Revenue', 'Cost', 'Profit'];
  const csv = [head, ...rows.map((r) => [LABEL[period](r.period), r.invoices, r.items, r.gross, r.discount, r.gst, r.revenue, r.cost, r.profit].map((v) => (typeof v === 'number' ? v.toFixed(2).replace(/\.00$/, '') : `"${v}"`)))]
    .map((r) => r.join(','))
    .join('\n');
  const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv' }));
  Object.assign(document.createElement('a'), { href: url, download: `sales-${period}-report.csv` }).click();
  URL.revokeObjectURL(url);
}

export default function Reports() {
  const [period, setPeriod] = useState('daily');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const { data, loading, error, reload } = useApi('/reports/sales', { period, from, to });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales reports"
        subtitle={data ? `${new Date(data.from).toLocaleDateString('en-IN', { dateStyle: 'medium' })} – ${new Date(data.to).toLocaleDateString('en-IN', { dateStyle: 'medium' })}` : 'Daily, weekly and monthly performance'}
        actions={
          <>
            <Segmented
              value={period}
              onChange={setPeriod}
              options={[
                { value: 'daily', label: 'Daily' },
                { value: 'weekly', label: 'Weekly' },
                { value: 'monthly', label: 'Monthly' },
              ]}
            />
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" aria-label="From" />
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-40" aria-label="To" />
            <Button variant="outline" icon={Download} disabled={!data?.rows?.length} onClick={() => downloadCsv(data.rows, period)}>
              CSV
            </Button>
          </>
        }
      />

      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading && !data ? (
        <Loading />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-6">
            <StatCard icon={IndianRupee} tone="green" label="Revenue" value={money0(data.summary.revenue)} />
            <StatCard icon={TrendingUp} tone="brand" label="Gross profit" value={money0(data.summary.profit)} footnote="After discounts, before GST" />
            <StatCard icon={ReceiptText} tone="ink" label="Bills" value={number(data.summary.invoices)} footnote={`${number(data.summary.items)} items sold`} />
            <StatCard icon={ShoppingBag} tone="teal" label="Average bill" value={money0(data.summary.avgBill)} />
            <StatCard icon={Percent} tone="amber" label="Discounts given" value={money0(data.summary.discount)} footnote={`GST collected ${money0(data.summary.gst)}`} />
            <StatCard icon={Ban} tone="red" label="Cancelled" value={number(data.summary.cancelled)} footnote="Excluded from totals" />
          </div>

          <Card title={`Revenue by ${{ daily: 'day', weekly: 'week', monthly: 'month' }[period]}`}>
            {data.rows.length ? <RevenueBars data={data.rows} tickFormat={LABEL[period]} /> : <EmptyState title="No sales in this range" />}
          </Card>

          <div className="grid gap-4 xl:grid-cols-3">
            <Card title="Top products" className="xl:col-span-2" bodyClass="p-3 sm:p-5">
              {data.topProducts.length ? (
                <div className="overflow-x-auto">
                  <table className="table-base">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Code</th>
                        <th className="text-right">Units</th>
                        <th className="text-right">Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.topProducts.map((p) => (
                        <tr key={p._id}>
                          <td>
                            {p.name} <span className="text-xs text-ink-400">· {p.size}</span>
                          </td>
                          <td className="font-mono text-xs">{p._id}</td>
                          <td className="num text-right">{number(p.quantity)}</td>
                          <td className="num text-right font-medium">{money(p.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState title="No product sales" />
              )}
            </Card>
            <div className="space-y-4">
              <Card title="By payment method">{data.payments.length ? <ShareBars rows={data.payments} labels={PAYMENT_LABELS} /> : <EmptyState title="—" />}</Card>
              <Card title="By category">{data.categories.length ? <ShareBars rows={data.categories} valueKey="revenue" /> : <EmptyState title="—" />}</Card>
            </div>
          </div>

          <Card title="Period breakdown" bodyClass="p-3 sm:p-5">
            {data.rows.length ? (
              <div className="overflow-x-auto">
                <table className="table-base">
                  <thead>
                    <tr>
                      <th>Period</th>
                      <th className="text-right">Bills</th>
                      <th className="text-right">Items</th>
                      <th className="text-right">Gross</th>
                      <th className="text-right">Discount</th>
                      <th className="text-right">GST</th>
                      <th className="text-right">Revenue</th>
                      <th className="text-right">Profit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...data.rows].reverse().map((r) => (
                      <tr key={r.period}>
                        <td className="whitespace-nowrap">{LABEL[period](r.period)}</td>
                        <td className="num text-right">{r.invoices}</td>
                        <td className="num text-right">{r.items}</td>
                        <td className="num text-right">{money(r.gross)}</td>
                        <td className="num text-right text-ink-500">{r.discount > 0 ? `−${money(r.discount)}` : '—'}</td>
                        <td className="num text-right text-ink-500">{money(r.gst)}</td>
                        <td className="num text-right font-medium">{money(r.revenue)}</td>
                        <td className={`num text-right ${r.profit < 0 ? 'text-red-600' : 'text-emerald-700'}`}>{money(r.profit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="No sales in this range" />
            )}
          </Card>
        </>
      )}
    </div>
  );
}
