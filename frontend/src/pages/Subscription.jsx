import { useCallback, useEffect, useState } from 'react';
import { CalendarClock, CreditCard, FlaskConical, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Badge, Button, Card, EmptyState, ErrorState, Loading, PageHeader, cx } from '../components/ui';
import PlanCards, { FeatureList } from '../components/PlanCards';
import { payForPlan } from '../utils/checkout';
import { date, money0 } from '../utils/format';

const STATUS = {
  active: { color: 'green', label: 'Active' },
  pending: { color: 'amber', label: 'Payment pending' },
  expired: { color: 'red', label: 'Expired' },
  suspended: { color: 'red', label: 'Suspended' },
};

export default function Subscription() {
  const { isAdmin, setShop } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [plan, setPlan] = useState('quarterly');
  const [paying, setPaying] = useState('');

  const load = useCallback(async () => {
    try {
      setError('');
      const res = (await api.get('/billing/status')).data.data;
      setData(res);
      setShop(res.shop);
      if (res.shop.plan) setPlan(res.shop.plan);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [setShop]);

  useEffect(() => {
    load();
  }, [load]);

  const pay = async (planId) => {
    setPaying(planId);
    try {
      const res = await payForPlan(planId);
      toast.success(res.test ? 'Test mode: payment marked as paid.' : res.message);
      await load();
    } catch (err) {
      if (err.cancelled) toast('Payment cancelled');
      else toast.error(errorMessage(err, 'Payment failed'));
    } finally {
      setPaying('');
    }
  };

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return <Loading />;

  const { shop, payments, testMode } = data;
  const st = STATUS[shop.status] || STATUS.pending;
  const active = shop.status === 'active';

  return (
    <div className="space-y-6">
      <PageHeader title="Subscription" subtitle="Your Soft Deals plan, renewals and payment history." />

      {testMode && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <FlaskConical className="mt-0.5 size-4 shrink-0" />
          <p>
            <b>Test mode:</b> Razorpay keys are not set on the server, so payments are marked as paid without charging. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to take real payments.
          </p>
        </div>
      )}

      {!active && (
        <div className="rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50 to-sky-50 px-5 py-4">
          <p className="font-semibold text-ink-900">{shop.status === 'pending' ? 'Complete your subscription to open your shop' : 'Your plan has ended. Renew to continue billing.'}</p>
          <p className="mt-1 text-sm text-ink-500">Your products, bills and customers are safe and will be there as soon as the plan is active.</p>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-ink-100 bg-white p-5">
          <p className="text-xs font-semibold tracking-wide text-ink-400 uppercase">Shop</p>
          <p className="mt-1 truncate text-lg font-semibold text-ink-900">{shop.name}</p>
          <Badge color={st.color} dot className="mt-2">
            {st.label}
          </Badge>
        </div>
        <div className="rounded-2xl border border-ink-100 bg-white p-5">
          <p className="text-xs font-semibold tracking-wide text-ink-400 uppercase">Current plan</p>
          <p className="mt-1 text-lg font-semibold text-ink-900">{shop.planName || '—'}</p>
          <p className="mt-1 text-sm text-ink-500">{shop.currentPeriodEnd ? `${active ? 'Valid till' : 'Ended on'} ${date(shop.currentPeriodEnd)}` : 'Not paid yet'}</p>
        </div>
        <div className={cx('rounded-2xl border p-5', active && shop.daysLeft <= 7 ? 'border-amber-200 bg-amber-50' : 'border-ink-100 bg-white')}>
          <p className="text-xs font-semibold tracking-wide text-ink-400 uppercase">Days left</p>
          <p className="num mt-1 flex items-center gap-2 text-2xl font-semibold text-ink-900">
            <CalendarClock className="size-5 text-ink-300" /> {active ? shop.daysLeft : 0}
          </p>
          {active && <p className="mt-1 text-xs text-ink-500">Renewing early adds the new period after the current one.</p>}
        </div>
      </div>

      <Card title={active ? 'Renew or change plan' : 'Choose a plan'} accent="indigo">
        {shop.isDemo ? (
          <p className="text-sm text-ink-500">This is the shared demo shop. Sign up from the login page to create your own shop and subscribe.</p>
        ) : !isAdmin ? (
          <p className="text-sm text-ink-500">Only the shop admin can pay for the plan. Ask your admin to {active ? 'renew' : 'subscribe'}.</p>
        ) : (
          <>
            <PlanCards
              value={plan}
              onChange={setPlan}
              current={active ? shop.plan : undefined}
              action={(p) => (
                <Button
                  variant={plan === p.id ? 'brand' : 'outline'}
                  className="w-full"
                  icon={CreditCard}
                  loading={paying === p.id}
                  disabled={Boolean(paying)}
                  onClick={(e) => {
                    e.stopPropagation();
                    pay(p.id);
                  }}
                >
                  {active ? 'Renew' : 'Pay'} ₹{p.price.toLocaleString('en-IN')}
                </Button>
              )}
            />
            <FeatureList className="mt-5" />
            <p className="mt-4 flex items-center gap-2 text-xs text-ink-500">
              <ShieldCheck className="size-4 text-emerald-600" /> Payments are processed securely by Razorpay (UPI, cards, net banking, wallets).
            </p>
          </>
        )}
      </Card>

      <Card title="Payment history" bodyClass="p-0">
        {payments.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-ink-50 text-left text-xs text-ink-500 uppercase">
                <tr>
                  <th className="px-5 py-3 font-semibold">Paid on</th>
                  <th className="px-5 py-3 font-semibold">Plan</th>
                  <th className="px-5 py-3 font-semibold">Period</th>
                  <th className="px-5 py-3 text-right font-semibold">Amount</th>
                  <th className="px-5 py-3 font-semibold">Payment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {payments.map((p) => (
                  <tr key={p._id}>
                    <td className="px-5 py-3">{date(p.paidAt)}</td>
                    <td className="px-5 py-3 font-medium text-ink-900">{p.planName}</td>
                    <td className="px-5 py-3 text-ink-500">
                      {date(p.periodStart)} – {date(p.periodEnd)}
                    </td>
                    <td className="num px-5 py-3 text-right font-semibold">{money0(p.amount)}</td>
                    <td className="px-5 py-3">
                      {p.mode === 'razorpay' ? <span className="font-mono text-xs text-ink-500">{p.paymentId}</span> : <Badge color={p.mode === 'test' ? 'amber' : 'gray'}>{p.mode === 'test' ? 'Test' : 'Complimentary'}</Badge>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={CreditCard} title="No payments yet" text="Your payments will appear here." />
        )}
      </Card>
    </div>
  );
}
