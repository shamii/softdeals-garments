import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, Lock, Mail, MapPin, Phone, ShieldCheck, Store, UserRound } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../api/client';
import { Spinner } from '../components/ui';
import AuthShell from '../components/AuthShell';
import PlanCards, { FeatureList, PLANS } from '../components/PlanCards';
import { payForPlan } from '../utils/checkout';

function IconInput({ icon: Icon, label, error, right, ...props }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <div className="relative">
        <Icon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-300" />
        <input className={`input pl-10 ${right ? 'pr-10' : ''} ${error ? 'border-red-300' : ''}`} {...props} />
        {right}
      </div>
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}

export default function Signup() {
  const { user, shop, signup } = useAuth();
  const navigate = useNavigate();
  const [plan, setPlan] = useState('quarterly');
  const [form, setForm] = useState({ shopName: '', ownerName: '', email: '', phone: '', city: '', password: '' });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  // Signed in already: an unpaid shop finishes on the subscription page.
  if (user && !busy) return <Navigate to={user.role === 'superadmin' ? '/platform' : shop?.status === 'active' ? '/' : '/subscription'} replace />;

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const chosen = PLANS.find((p) => p.id === plan);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});
    setBusy('account');
    let created = false;
    try {
      await signup({ ...form, plan, phone: form.phone.replace(/\D/g, ''), city: form.city || undefined });
      created = true;
      setBusy('payment');
      const res = await payForPlan(plan);
      toast.success(res.test ? 'Test mode: payment marked as paid. Your shop is ready!' : res.message);
      // Full reload so the app starts with the active subscription.
      window.location.assign('/');
    } catch (err) {
      setBusy('');
      if (created) {
        // The account exists; finish paying from the subscription page.
        if (!err.cancelled) toast.error(errorMessage(err, 'Payment failed'));
        else toast('Payment cancelled. You can complete it any time.');
        navigate('/subscription', { replace: true });
        return;
      }
      const details = err?.response?.data?.details;
      if (details?.length) setFieldErrors(Object.fromEntries(details.map((d) => [d.field, d.message])));
      setError(errorMessage(err, 'Sign up failed'));
    }
  };

  return (
    <AuthShell wide>
      <form onSubmit={submit} className="rounded-3xl border border-white bg-white/95 p-6 shadow-xl shadow-blue-900/10 backdrop-blur sm:p-8">
        <div className="text-center">
          <h2 className="text-xl font-bold text-ink-900">Sign up &amp; subscribe</h2>
          <p className="mt-1 text-sm text-ink-500">Your own private shop: your products, bills and customers are visible only to your account. Starts with 50 ready-to-bill garments you can edit.</p>
        </div>

        <p className="mt-7 mb-4 text-xs font-bold tracking-[0.18em] text-ink-400">1 · CHOOSE YOUR PLAN</p>
        <PlanCards value={plan} onChange={setPlan} />
        <FeatureList className="mt-5 rounded-2xl bg-ink-50/70 p-4" />

        <p className="mt-8 mb-4 text-xs font-bold tracking-[0.18em] text-ink-400">2 · YOUR SHOP &amp; LOGIN</p>
        {error && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        <div className="grid gap-4 sm:grid-cols-2">
          <IconInput icon={Store} label="Shop name" required value={form.shopName} onChange={set('shopName')} placeholder="e.g. Sharma Fashion House" error={fieldErrors.shopName} autoFocus />
          <IconInput icon={UserRound} label="Your name" required value={form.ownerName} onChange={set('ownerName')} placeholder="Owner's full name" error={fieldErrors.ownerName} />
          <IconInput icon={Mail} label="Email (your login)" type="email" autoComplete="username" required value={form.email} onChange={set('email')} placeholder="you@yourshop.com" error={fieldErrors.email} />
          <IconInput icon={Phone} label="Mobile number" inputMode="numeric" required value={form.phone} onChange={set('phone')} placeholder="10-digit mobile" error={fieldErrors.phone} />
          <IconInput icon={MapPin} label="City (optional)" value={form.city} onChange={set('city')} placeholder="e.g. Lucknow" error={fieldErrors.city} />
          <IconInput
            icon={Lock}
            label="Create password"
            type={show ? 'text' : 'password'}
            autoComplete="new-password"
            required
            minLength={8}
            value={form.password}
            onChange={set('password')}
            placeholder="At least 8 characters"
            error={fieldErrors.password}
            right={
              <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-1/2 right-3 -translate-y-1/2 text-ink-400 hover:text-ink-700" aria-label={show ? 'Hide password' : 'Show password'}>
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            }
          />
        </div>

        <div className="mt-7 flex flex-col items-center gap-3 border-t border-ink-100 pt-6 sm:flex-row sm:justify-between">
          <p className="flex items-center gap-2 text-xs text-ink-500">
            <ShieldCheck className="size-4 text-emerald-600" /> Secure payment with Razorpay: UPI, cards, net banking
          </p>
          <button
            type="submit"
            disabled={Boolean(busy)}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-500/30 transition hover:from-blue-700 hover:to-sky-600 disabled:opacity-70 sm:w-auto"
          >
            {busy && <Spinner className="size-4 text-white" />}
            {busy === 'account' ? 'Creating your shop…' : busy === 'payment' ? 'Waiting for payment…' : `Continue to Pay ₹${chosen.price.toLocaleString('en-IN')}`}
            {!busy && <ArrowRight className="size-4" />}
          </button>
        </div>
      </form>

      <p className="mt-6 text-center text-sm text-ink-500">
        Already subscribed?{' '}
        <Link to="/login" className="font-semibold text-blue-600 hover:text-blue-700">
          Sign in to your shop →
        </Link>
      </p>
    </AuthShell>
  );
}
