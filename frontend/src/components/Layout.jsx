import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BarChart3, Boxes, ClipboardList, CreditCard, FlaskConical, Gift, LayoutGrid, LogOut, Menu, MessageCircle, Receipt, Settings, Shirt, ShoppingCart, TriangleAlert, Users, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import api, { fileUrl } from '../api/client';
import { cx } from './ui';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutGrid, end: true },
  { to: '/pos', label: 'New Bill (POS)', icon: ShoppingCart },
  { to: '/products', label: 'Products', icon: Shirt },
  { to: '/inventory', label: 'Inventory', icon: Boxes },
  { to: '/sales', label: 'Sales & Invoices', icon: Receipt },
  { to: '/customers', label: 'Customers', icon: Users },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/offers', label: 'WhatsApp Offers', icon: MessageCircle, adminOnly: true },
  { to: '/subscription', label: 'Subscription', icon: CreditCard },
];

function initials(name = '') {
  return name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

/** Current time, refreshed every second. */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** Blue ribbon hanging from the top centre of the header, with today's date and a live clock. */
function DateRibbon() {
  const now = useNow();
  const day = now.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const time = now.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
  return (
    <>
      {/* Smaller screens: plain text, the ribbon would collide with the header buttons */}
      <p className="hidden text-sm text-ink-400 sm:block xl:hidden">{day}</p>
      <div className="pointer-events-none absolute top-0 left-[calc(50%-5rem)] hidden -translate-x-1/2 xl:block" aria-label={`${day}, ${time}`}>
        {/* Curled ends of the ribbon */}
        <span className="absolute top-0 -left-5 h-4 w-8 rounded-tl-[100%] bg-gradient-to-br from-sky-600 to-blue-900" />
        <span className="absolute top-0 -right-5 h-4 w-8 rounded-tr-[100%] bg-gradient-to-bl from-sky-600 to-blue-900" />
        <div className="relative flex h-[60px] flex-col items-center justify-center gap-0.5 rounded-b-[2.25rem] bg-gradient-to-b from-sky-400 via-sky-500 to-blue-600 px-12 text-center text-white shadow-[0_10px_20px_-8px_rgba(2,132,199,0.7)]">
          <span className="absolute inset-x-6 top-0 h-px bg-white/40" />
          <p className="text-sm leading-tight font-semibold tracking-wide whitespace-nowrap drop-shadow-sm">{day}</p>
          <p className="num text-xs leading-tight font-medium text-sky-50/90">{time}</p>
        </div>
      </div>
    </>
  );
}

/** Demo-shop notice, or a reminder when the plan ends within a week. */
function PlanBanner({ shop, isAdmin }) {
  const { pathname } = useLocation();
  const { logout } = useAuth();
  const navigate = useNavigate();
  if (!shop || pathname === '/subscription') return null;
  if (shop.isDemo) {
    return (
      <div className="no-print mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-800">
        <FlaskConical className="size-4" /> You are exploring the <b>demo shop</b> with sample data.
        <button type="button" className="font-semibold underline" onClick={() => logout().then(() => navigate('/signup'))}>
          Create your own shop →
        </button>
      </div>
    );
  }
  if (shop.status === 'grace') {
    return (
      <div className="no-print mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-800">
        <TriangleAlert className="size-4" />
        Your plan has ended. You have <b>{shop.daysLeft} grace {shop.daysLeft === 1 ? 'day' : 'days'}</b> left (until {new Date(shop.accessUntil).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}).
        {isAdmin ? (
          <NavLink to="/subscription" className="font-semibold underline">
            Renew now →
          </NavLink>
        ) : (
          ' Ask your admin to renew.'
        )}
      </div>
    );
  }
  if (shop.status !== 'active' || shop.daysLeft > 7) return null;
  return (
    <div className="no-print mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
      <TriangleAlert className="size-4" />
      Your {shop.planName} plan ends in <b>{shop.daysLeft} {shop.daysLeft === 1 ? 'day' : 'days'}</b>.
      {isAdmin ? (
        <NavLink to="/subscription" className="font-semibold underline">
          Renew now →
        </NavLink>
      ) : (
        ' Ask your admin to renew.'
      )}
    </div>
  );
}

const DISMISSED_KEY = 'sd_dismissed_offers';
const dismissedOffers = () => {
  try {
    return JSON.parse(localStorage.getItem(DISMISSED_KEY)) || [];
  } catch {
    return [];
  }
};

/** Offers from Soft Deals (the platform owner) to this shop. Admins only: they pay for the plan. */
function OfferBanner({ shop, isAdmin }) {
  const { pathname } = useLocation();
  const [offers, setOffers] = useState([]);
  const [hidden, setHidden] = useState(dismissedOffers);
  const shopId = shop?._id;
  const show = Boolean(shopId) && isAdmin && !shop.isDemo;

  useEffect(() => {
    if (!show) return undefined;
    let alive = true;
    api
      .get('/billing/offers')
      .then((r) => alive && setOffers(r.data.data))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [show, shopId]);

  const offer = offers.find((o) => !hidden.includes(o._id));
  if (!show || !offer || pathname === '/subscription') return null;
  const dismiss = () => {
    const next = [...hidden, offer._id].slice(-50);
    localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
    setHidden(next);
  };
  return (
    <div className="no-print mb-6 flex items-start gap-3 rounded-2xl border border-rose-200 bg-gradient-to-r from-rose-50 to-violet-50 px-4 py-3 text-sm">
      <Gift className="mt-0.5 size-5 shrink-0 text-rose-500" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-ink-900">
          {offer.title}
          {offer.discountPercent > 0 && <span className="ml-2 rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white">{offer.discountPercent}% OFF</span>}
        </p>
        <p className="mt-0.5 whitespace-pre-line text-ink-600">{offer.message}</p>
        <p className="mt-1 text-xs text-ink-400">
          Valid till {new Date(offer.validUntil).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} ·{' '}
          <NavLink to="/subscription" className="font-semibold text-blue-600 underline">
            {offer.discountPercent > 0 ? 'Use this offer →' : 'View plans →'}
          </NavLink>
        </p>
      </div>
      <button type="button" onClick={dismiss} className="rounded-lg p-1 text-ink-400 hover:bg-white hover:text-ink-700" aria-label="Dismiss offer">
        <X className="size-4" />
      </button>
    </div>
  );
}

export default function Layout() {
  const { user, shop, settings, logout, isAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => setOpen(false), [location.pathname]);

  const doLogout = async () => {
    await logout();
    toast.success('Logged out');
    navigate('/login', { replace: true });
  };

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-6 pt-6 pb-5">
        {settings?.logo ? (
          <img src={fileUrl(settings.logo)} alt="" className="size-10 rounded-xl object-cover" />
        ) : (
          <span className="grid size-10 place-items-center rounded-xl bg-ink-800 text-white">
            <Shirt className="size-5" />
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-lg leading-tight font-bold text-ink-900">{settings?.shopName || 'Garment Shop'}</p>
          <p className="truncate text-xs text-ink-400">{settings?.tagline || 'Management & Billing'}</p>
        </div>
      </div>

      <div className="mx-6 mb-4 rounded-2xl bg-ink-50 px-4 py-3">
        <p className="text-sm font-semibold text-ink-800">Welcome back, {user?.name?.split(' ')[0]}!</p>
        <p className="mt-0.5 text-xs text-ink-400">
          {user?.lastLoginAt ? `Signed in ${new Date(user.lastLoginAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}` : 'Have a great day of sales'}
        </p>
      </div>

      <nav className="flex-1 space-y-1 px-4">
        {NAV.filter((n) => !n.adminOnly || isAdmin).map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cx('flex items-center gap-3 rounded-xl px-4 py-3 text-[15px] transition', isActive ? 'bg-ink-800 font-medium text-white shadow-sm' : 'text-ink-600 hover:bg-ink-50 hover:text-ink-900')
            }
          >
            <Icon className="size-[18px]" />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="space-y-1 px-4 pb-6">
        <NavLink
          to="/settings"
          className={({ isActive }) => cx('flex items-center gap-3 rounded-xl px-4 py-3 text-[15px] transition', isActive ? 'bg-ink-800 text-white' : 'text-ink-600 hover:bg-ink-50')}
        >
          <Settings className="size-[18px]" /> Settings
        </NavLink>
        <button onClick={doLogout} className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-[15px] text-ink-600 transition hover:bg-red-50 hover:text-red-600">
          <LogOut className="size-[18px]" /> Logout
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:pl-72">
      {/* Desktop sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-72 border-r border-ink-100 bg-white lg:block">{sidebar}</aside>

      {/* Mobile drawer */}
      {open && (
        <div className="no-print fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink-900/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-white shadow-xl">
            <button className="absolute top-5 right-4 rounded-lg p-1.5 text-ink-500 hover:bg-ink-100" onClick={() => setOpen(false)} aria-label="Close menu">
              <X className="size-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <header className="no-print sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-ink-100 bg-white/90 px-4 backdrop-blur sm:px-6 lg:px-8">
        <button className="rounded-lg p-2 text-ink-600 hover:bg-ink-100 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
          <Menu className="size-5" />
        </button>
        <DateRibbon />
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <NavLink to="/inventory?tab=low" className="grid size-10 place-items-center rounded-xl border border-ink-100 text-ink-600 hover:bg-ink-50" title="Low stock">
            <ClipboardList className="size-4" />
          </NavLink>
          <div className="flex items-center gap-3 rounded-xl border border-ink-100 py-1.5 pr-3 pl-1.5">
            <span className="grid size-8 place-items-center rounded-lg bg-brand-100 text-xs font-semibold text-brand-700">{initials(user?.name)}</span>
            <div className="hidden leading-tight sm:block">
              <p className="text-sm font-medium text-ink-900">{user?.name}</p>
              <p className="text-xs text-ink-400 capitalize">{user?.role}</p>
            </div>
          </div>
        </div>
      </header>

      <main className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <PlanBanner shop={shop} isAdmin={isAdmin} />
        <OfferBanner shop={shop} isAdmin={isAdmin} />
        <Outlet />
      </main>
    </div>
  );
}
