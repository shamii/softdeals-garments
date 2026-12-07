import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Ban, Download, History, Printer } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { errorMessage } from '../api/client';
import { useApi } from '../hooks';
import { useAuth } from '../context/AuthContext';
import { A4Invoice, PrintPortal, ThermalReceipt, printInvoice } from '../components/Invoice';
import { Badge, Button, Card, ConfirmDialog, ErrorState, Loading, Segmented } from '../components/ui';
import { dateTime, money } from '../utils/format';

export default function InvoicePage() {
  const { id } = useParams();
  const { settings, isAdmin } = useAuth();
  const { data: sale, loading, error, reload, setData } = useApi(`/sales/${id}`);
  const [format, setFormat] = useState(settings?.defaultPrintFormat || 'a4');
  const [cancelling, setCancelling] = useState(false);

  if (loading && !sale) return <Loading />;
  if (error) return <ErrorState message={error} onRetry={reload} />;

  const cancel = async (reason) => {
    try {
      const res = await api.post(`/sales/${sale._id}/cancel`, { reason });
      toast.success(res.data.message);
      setData(res.data.data);
      setCancelling(false);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const download = () => {
    toast('In the print dialog, choose "Save as PDF" as the printer.', { icon: '📄', duration: 5000 });
    printInvoice(format);
  };

  const doc = format === 'a4' ? <A4Invoice sale={sale} shop={settings} /> : <ThermalReceipt sale={sale} shop={settings} />;

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link to="/sales" className="grid size-10 place-items-center rounded-xl border border-ink-200 bg-white text-ink-600 hover:bg-ink-50" aria-label="Back to sales">
            <ArrowLeft className="size-4" />
          </Link>
          <div>
            <h1 className="flex items-center gap-3 font-mono text-xl font-semibold text-ink-900">
              {sale.invoiceNo}
              {sale.status === 'COMPLETED' ? <Badge color="green">Completed</Badge> : <Badge color="red">Cancelled</Badge>}
            </h1>
            <p className="text-sm text-ink-500">
              {dateTime(sale.createdAt)} · {money(sale.grandTotal)}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={format}
            onChange={setFormat}
            options={[
              { value: 'a4', label: 'A4' },
              { value: 'thermal', label: '80mm' },
            ]}
          />
          <Button variant="outline" icon={Download} onClick={download}>
            PDF
          </Button>
          <Button icon={Printer} onClick={() => printInvoice(format)}>
            Print
          </Button>
          {isAdmin && sale.status === 'COMPLETED' && (
            <Button variant="danger-outline" icon={Ban} onClick={() => setCancelling(true)}>
              Cancel sale
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <div className="overflow-x-auto rounded-2xl bg-ink-100/70 p-3 sm:p-6">
          <div className="shadow-sm">{doc}</div>
        </div>

        <div className="space-y-4">
          {sale.status === 'CANCELLED' && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <p className="font-semibold">Cancelled on {dateTime(sale.cancelledAt)}</p>
              <p className="mt-1">Reason: {sale.cancelReason}</p>
              <p className="mt-1 text-xs text-red-700/80">Stock was returned to inventory.</p>
            </div>
          )}
          <Card title="Summary">
            <dl className="num space-y-2 text-sm">
              {[
                ['Items', sale.totalQuantity],
                ['Subtotal', money(sale.subtotal)],
                ['Discounts', `−${money(sale.itemDiscountTotal + sale.overallDiscountAmount)}`],
                ['GST', sale.gstEnabled ? `${money(sale.gstAmount)} (${sale.gstRate}%)` : 'Not applied'],
                ['Grand total', money(sale.grandTotal)],
                ['Cost of goods', money(sale.costTotal)],
                ['Gross profit', money(sale.taxableAmount - sale.costTotal)],
                ['Loyalty points', sale.loyaltyPointsEarned],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-2">
                  <dt className="text-ink-500">{k}</dt>
                  <dd className="text-right font-medium text-ink-900">{v}</dd>
                </div>
              ))}
            </dl>
            {sale.customer && (
              <Link to={`/customers/${sale.customer._id}`} className="mt-4 block text-sm font-medium text-brand-600 hover:underline">
                View customer history →
              </Link>
            )}
          </Card>
          <Card title={<h2 className="flex items-center gap-2 text-base font-semibold text-ink-900"><History className="size-4" /> Audit trail</h2>}>
            <ol className="space-y-3 border-l-2 border-ink-100 pl-4 text-sm">
              {sale.auditLog.map((a, i) => (
                <li key={i} className="relative">
                  <span className={`absolute top-1.5 -left-[21px] size-2.5 rounded-full ${a.action === 'CANCELLED' ? 'bg-red-500' : 'bg-emerald-500'}`} />
                  <p className="font-medium text-ink-800">
                    {a.action === 'CREATED' ? 'Bill created' : a.action === 'CANCELLED' ? 'Bill cancelled' : a.action}
                    {a.byName && <span className="font-normal text-ink-500"> by {a.byName}</span>}
                  </p>
                  <p className="text-xs text-ink-400">{dateTime(a.at)}</p>
                  {a.note && <p className="mt-0.5 text-xs text-ink-600">“{a.note}”</p>}
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>

      <PrintPortal>{doc}</PrintPortal>

      <ConfirmDialog
        open={cancelling}
        onClose={() => setCancelling(false)}
        onConfirm={cancel}
        title={`Cancel ${sale.invoiceNo}?`}
        confirmLabel="Cancel sale"
        requireReason
        reasonLabel="Reason for cancellation *"
        message={<p>All {sale.totalQuantity} items will be returned to stock and the customer's totals reversed. The invoice is kept, marked CANCELLED, with this action in its audit trail.</p>}
      />
    </div>
  );
}
