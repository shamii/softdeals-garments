import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, Boxes, CalendarDays, IndianRupee, Info, Package, ReceiptText, ShoppingCart, Tag, Wallet } from 'lucide-react';
import { useApi } from '../hooks';
import { Badge, Button, Card, EmptyState, ErrorState, Loading, PageHeader, StatCard } from '../components/ui';
import { RevenueArea, ShareBars } from '../components/SalesChart';
import { money, money0, number, pctChange, PAYMENT_LABELS, time, date } from '../utils/format';

const shortDay = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const longDay = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

export default function Dashboard() {
  const { data, loading, error, reload } = useApi('/reports/dashboard');
  const navigate = useNavigate();

  if (loading && !data) return <Loading />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const d = data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle="Today's snapshot of sales, stock and recent activity"
        actions={
          <Button icon={ShoppingCart} onClick={() => navigate('/pos')}>
            New bill
          </Button>
        }
      />

      {(d.stock.outOfStock > 0 || d.stock.lowStock > 0) && (
        <div className="flex gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4">
          <Info className="mt-0.5 size-5 shrink-0 text-amber-500" />
          <div className="flex-1">
            <p className="font-semibold text-amber-600">Stock alert</p>
            <p className="mt-0.5 text-sm text-ink-700">
              {d.stock.outOfStock} item{d.stock.outOfStock === 1 ? ' is' : 's are'} out of stock and {d.stock.lowStock} item{d.stock.lowStock === 1 ? ' is' : 's are'} running low. Review and restock
              to avoid missed sales.
            </p>
          </div>
          <Link to="/inventory?tab=low" className="self-center text-sm font-medium whitespace-nowrap text-amber-700 hover:underline">
            Review →
          </Link>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-6">
        <StatCard icon={Tag} tone="violet" label="Total products" value={number(d.stock.products)} footnote="Active SKUs" onClick={() => navigate('/products')} />
        <StatCard icon={Boxes} tone="sky" label="Total stock" value={number(d.stock.units)} footnote={`Worth ${money0(d.stock.stockValue)} at cost`} onClick={() => navigate('/inventory')} />
        <StatCard icon={IndianRupee} tone="emerald" label="Today's sales" value={money0(d.today.revenue)} trend={pctChange(d.today.revenue, d.yesterday.revenue)} footnote={`${d.today.count} bills · vs yesterday`} />
        <StatCard icon={CalendarDays} tone="pink" label="Monthly sales" value={money0(d.month.revenue)} trend={pctChange(d.month.revenue, d.lastMonth.revenue)} footnote={`${d.month.count} bills · vs last month`} />
        <StatCard icon={Wallet} tone="indigo" label="Total revenue" value={money0(d.allTime.revenue)} footnote={`${number(d.allTime.count)} bills all time`} onClick={() => navigate('/reports')} />
        <StatCard icon={AlertTriangle} tone="amber" label="Low stock" value={number(d.stock.lowStock + d.stock.outOfStock)} footnote={`${d.stock.outOfStock} out of stock`} onClick={() => navigate('/inventory?tab=low')} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card accent="indigo" title="Sales, last 14 days" className="xl:col-span-2" action={<span className="num text-sm text-ink-500">{money0(d.trend.reduce((s, x) => s + x.revenue, 0))} total</span>}>
          <RevenueArea color="#6366f1" data={d.trend} tickFormat={shortDay} labelFormat={longDay} />
        </Card>
        <Card accent="sky" title="Payment methods" action={<span className="text-xs text-ink-400">This month</span>}>
          {d.payments.length ? <ShareBars colorful rows={d.payments} labels={PAYMENT_LABELS} /> : <EmptyState title="No sales this month" />}
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <Card accent="emerald" title="Recent transactions" className="xl:col-span-3" bodyClass="p-3 sm:p-5" action={<Link to="/sales" className="text-sm font-medium text-brand-600 hover:underline">See all</Link>}>
          {d.recent.length ? (
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr className="[&>th]:bg-emerald-200 [&>th]:text-emerald-950">
                    <th>Invoice</th>
                    <th>Customer</th>
                    <th>Time</th>
                    <th>Payment</th>
                    <th className="text-right">Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {d.recent.map((s) => (
                    <tr key={s._id} className="cursor-pointer even:[&>td]:!bg-emerald-50/60 hover:[&>td]:!bg-emerald-100/70" onClick={() => navigate(`/sales/${s._id}`)}>
                      <td className="font-mono text-xs font-semibold text-ink-800">{s.invoiceNo}</td>
                      <td className="text-ink-600">{s.customerName || 'Walk-in'}</td>
                      <td className="text-xs whitespace-nowrap text-ink-500">
                        {date(s.createdAt)} · {time(s.createdAt)}
                      </td>
                      <td className="text-ink-600">{PAYMENT_LABELS[s.paymentMethod]}</td>
                      <td className="num text-right font-medium">{money(s.grandTotal)}</td>
                      <td>{s.status === 'COMPLETED' ? <Badge color="green">Paid</Badge> : <Badge color="red">Cancelled</Badge>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={ReceiptText} title="No sales yet" text="Bills you create in the POS will show up here." />
          )}
        </Card>

        <Card accent="red" title="Low stock items" className="xl:col-span-2" bodyClass="p-3 sm:p-5" action={<Link to="/inventory?tab=low" className="text-sm font-medium text-brand-600 hover:underline">Restock</Link>}>
          {d.lowStock.length ? (
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr className="[&>th]:bg-red-300 [&>th]:text-ink-900">
                    <th>Product</th>
                    <th>Code</th>
                    <th className="text-right">Stock</th>
                  </tr>
                </thead>
                <tbody>
                  {d.lowStock.map((p) => (
                    <tr key={p._id} className="even:[&>td]:!bg-red-50">
                      <td>
                        <p className="font-medium text-ink-800">{p.name}</p>
                        <p className="text-xs text-ink-400">
                          {p.size} {p.color && `· ${p.color}`}
                        </p>
                      </td>
                      <td className="font-mono text-xs">{p.code}</td>
                      <td className="text-right">{p.quantity === 0 ? <Badge color="red">Out</Badge> : <span className="num font-semibold text-amber-700">{p.quantity}</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={Package} title="All stocked up" text="No products are below their low-stock level." />
          )}
        </Card>
      </div>

      <Card accent="amber" title="Top selling items" action={<span className="text-xs text-ink-400">This month</span>} bodyClass="p-3 sm:p-5">
        {d.topProducts.length ? (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr className="[&>th]:bg-amber-200 [&>th]:text-amber-950">
                  <th>Product</th>
                  <th>Code</th>
                  <th>Size</th>
                  <th className="text-right">Units sold</th>
                  <th className="text-right">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {d.topProducts.map((p) => (
                  <tr key={p._id} className="even:[&>td]:!bg-amber-50/70">
                    <td className="font-medium text-ink-800">{p.name}</td>
                    <td className="font-mono text-xs">{p._id}</td>
                    <td>{p.size}</td>
                    <td className="num text-right">{number(p.quantity)}</td>
                    <td className="num text-right font-medium">{money(p.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No sales this month yet" />
        )}
      </Card>
    </div>
  );
}
