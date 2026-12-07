import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BarChart3, Boxes, ClipboardList, LayoutGrid, LogOut, Menu, MessageCircle, Receipt, Settings, Shirt, ShoppingCart, Users, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { fileUrl } from '../api/client';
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
];

function initials(name = '') {
  return name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export default function Layout() {
  const { user, settings, logout, isAdmin } = useAuth();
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
        <p className="hidden text-sm text-ink-400 sm:block">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <NavLink to="/pos" className="hidden h-10 items-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-medium text-white shadow-sm transition hover:bg-brand-700 sm:inline-flex">
            <ShoppingCart className="size-4" /> New Bill
          </NavLink>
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
        <Outlet />
      </main>
    </div>
  );
}
