import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, BadgeIndianRupee, Eye, EyeOff, Lock, Mail, ShieldCheck, UserRound } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../api/client';
import { Spinner } from '../components/ui';
import AuthShell from '../components/AuthShell';

const DEMO_ROLES = [
  { role: 'admin', label: 'Shop Admin', icon: ShieldCheck, tone: 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100' },
  { role: 'staff', label: 'Staff / Cashier', icon: UserRound, tone: 'border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100' },
];

export default function Login() {
  const { user, login, demoLogin } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ email: '', password: '' });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const next = params.get('next') && params.get('next').startsWith('/') ? params.get('next') : '/';
  if (user) return <Navigate to={user.role === 'superadmin' ? '/platform' : next} replace />;

  const finish = (u) => {
    toast.success(`Welcome, ${u.name.split(' ')[0]}!`);
    navigate(u.role === 'superadmin' ? '/platform' : next, { replace: true });
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy('login');
    try {
      finish(await login(form.email.trim(), form.password));
    } catch (err) {
      setError(errorMessage(err, 'Login failed'));
    } finally {
      setBusy('');
    }
  };

  const demo = async (role) => {
    setError('');
    setBusy(role);
    try {
      finish(await demoLogin(role));
    } catch (err) {
      setError(errorMessage(err, 'Demo login failed'));
    } finally {
      setBusy('');
    }
  };

  return (
    <AuthShell>
      <div className="rounded-3xl border border-white bg-white/95 p-7 shadow-xl shadow-blue-900/10 backdrop-blur sm:p-8">
        <h2 className="text-center text-xl font-bold text-ink-900">Sign in to your shop</h2>

        {error && <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block">
            <span className="label">Email address</span>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-300" />
              <input className="input pl-10" type="email" autoComplete="username" required autoFocus value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@yourshop.com" />
            </div>
          </label>
          <label className="block">
            <span className="label">Password</span>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-300" />
              <input className="input pr-10 pl-10" type={show ? 'text' : 'password'} autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••••" />
              <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-1/2 right-3 -translate-y-1/2 text-ink-400 hover:text-ink-700" aria-label={show ? 'Hide password' : 'Show password'}>
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </label>
          <button
            type="submit"
            disabled={Boolean(busy)}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-500/30 transition hover:from-blue-700 hover:to-sky-600 disabled:opacity-70"
          >
            {busy === 'login' ? <Spinner className="size-4 text-white" /> : null}
            Sign In <ArrowRight className="size-4" />
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-ink-500">
          New garment shop?{' '}
          <Link to="/signup" className="font-semibold whitespace-nowrap text-blue-600 hover:text-blue-700">
            Sign Up &amp; Subscribe to a Plan →
          </Link>
        </p>

        <div className="mt-6 border-t border-ink-100 pt-5">
          <p className="text-center text-[11px] font-bold tracking-[0.18em] text-ink-400">QUICK DEMO LOGIN (ONE CLICK, SAMPLE DATA)</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {DEMO_ROLES.map(({ role, label, icon: Icon, tone }) => (
              <button key={role} type="button" disabled={Boolean(busy)} onClick={() => demo(role)} className={`flex items-center justify-center gap-2 rounded-full border px-3 py-2 text-xs font-semibold transition disabled:opacity-60 ${tone}`}>
                {busy === role ? <Spinner className="size-3.5" /> : <Icon className="size-3.5" />}
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <Link to="/signup" className="mx-auto mt-6 flex w-fit items-center gap-2 rounded-full border border-blue-100 bg-white/90 px-5 py-2.5 text-sm font-medium text-blue-700 shadow-sm transition hover:bg-white hover:shadow">
        <BadgeIndianRupee className="size-4" />
        Plans: ₹499/month · ₹1,299/quarter · ₹4,999/year
      </Link>
      <p className="mt-6 text-center text-xs text-ink-400">© {new Date().getFullYear()} Soft Deals · Secure payments by Razorpay</p>
    </AuthShell>
  );
}
