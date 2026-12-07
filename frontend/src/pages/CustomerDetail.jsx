import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Award, IndianRupee, Pencil, ReceiptText, ShoppingBag } from 'lucide-react';
import { useApi } from '../hooks';
import { CustomerForm } from './Customers';
import { Badge, Button, Card, EmptyState, ErrorState, Loading, StatCard } from '../components/ui';
import { PAYMENT_LABELS, date, dateTime, money, number } from '../utils/format';

export default function CustomerDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: c, raw, loading, error, reload } = useApi(`/customers/${id}`);
  const [editing, setEditing] = useState(false);

  if (loading && !c) return <Loading />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const purchases = raw?.purchases || [];
  const completed = purchases.filter((p) => p.status === 'COMPLETED');

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link to="/customers" className="grid size-10 place-items-center rounded-xl border border-ink-200 bg-white text-ink-600 hover:bg-ink-50" aria-label="Back">
            <ArrowLeft className="size-4" />
          </Link>
          <div>
            <h1 className="text-2xl font-semibold text-ink-900">{c.name}</h1>
            <p className="text-sm text-ink-500">
              {c.mobile}
              {c.email && ` · ${c.email}`} · Customer since {date(c.createdAt)}
            </p>
          </div>
        </div>
        <Button variant="outline" icon={Pencil} onClick={() => setEditing(true)}>
          Edit
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard icon={ReceiptText} tone="brand" label="Bills" value={number(c.totalPurchases)} />
        <StatCard icon={IndianRupee} tone="green" label="Total spent" value={money(c.totalSpent)} />
        <StatCard icon={ShoppingBag} tone="teal" label="Average bill" value={money(c.totalPurchases ? c.totalSpent / c.totalPurchases : 0)} />
        <StatCard icon={Award} tone="amber" label="Loyalty points" value={number(c.loyaltyPoints)} footnote={c.lastPurchaseAt ? `Last visit ${date(c.lastPurchaseAt)}` : 'No purchases yet'} />
      </div>

      {(c.address || c.notes) && (
        <Card>
          {c.address && <p className="text-sm text-ink-600"><b className="text-ink-800">Address:</b> {c.address}</p>}
          {c.notes && <p className="mt-1 text-sm text-ink-600"><b className="text-ink-800">Notes:</b> {c.notes}</p>}
        </Card>
      )}

      <Card title="Purchase history" bodyClass="p-3 sm:p-5" action={<span className="text-sm text-ink-400">{completed.length} completed</span>}>
        {!purchases.length ? (
          <EmptyState icon={ReceiptText} title="No purchases yet" />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Date</th>
                  <th>Items</th>
                  <th>Payment</th>
                  <th className="text-right">Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {purchases.map((s) => (
                  <tr key={s._id} className="cursor-pointer hover:[&>td]:bg-brand-100/50" onClick={() => navigate(`/sales/${s._id}`)}>
                    <td className="font-mono text-xs font-semibold">{s.invoiceNo}</td>
                    <td className="text-xs whitespace-nowrap text-ink-500">{dateTime(s.createdAt)}</td>
                    <td className="max-w-72 truncate text-ink-600">{s.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}</td>
                    <td>{PAYMENT_LABELS[s.paymentMethod]}</td>
                    <td className="num text-right font-medium">{money(s.grandTotal)}</td>
                    <td>{s.status === 'COMPLETED' ? <Badge color="green">Completed</Badge> : <Badge color="red">Cancelled</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <CustomerForm open={editing} customer={c} onClose={() => setEditing(false)} onSaved={reload} />
    </div>
  );
}
