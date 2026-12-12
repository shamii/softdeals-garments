import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BadgeIndianRupee, CalendarPlus, CircleCheck, CircleSlash, Clock, LogOut, Shirt, Store } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Badge, Button, ErrorState, Loading, SearchInput, Segmented, StatCard } from '../components/ui';
import { date, money0, number } from '../utils/format';

const STATUS = { active: 'green', pending: 'amber', expired: 'red', suspended: 'gray' };
const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'pending', label: 'Pending' },
  { value: 'expired', label: 'Expired' },
];

/** Platform owner: every subscriber shop, its plan and usage. Shop data itself stays private to each shop. */
export default function Platform() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState('');

  const load = useCallback(async () => {
    try {
      setError('');
      setData((await api.get('/platform/shops')).data);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data?.data || []).filter((s) => (filter === 'all' || s.status === filter) && (!term || [s.name, s.ownerName, s.email, s.phone, s.city].some((v) => v?.toLowerCase().includes(term))));
  }, [data, q, filter]);

  const update = async (shop, body, msg) => {
    setBusy(shop._id);
    try {
      await api.patch(`/platform/shops/${shop._id}`, body);
      toast.success(msg);
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const doLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-20 border-b border-ink-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
          <span className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-sky-500 via-blue-600 to-violet-600 text-white">
            <Shirt className="size-5" />
          </span>
          <div className="leading-tight">
            <p className="font-bold text-ink-900">Soft Deals · Platform</p>
            <p className="text-xs text-ink-400">Subscribers &amp; plans</p>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-sm text-ink-500 sm:block">{user?.name}</span>
            <Button variant="outline" size="sm" icon={LogOut} onClick={doLogout}>
              Logout
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:py-8">
        {error ? (
          <ErrorState message={error} onRetry={load} />
        ) : !data ? (
          <Loading />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <StatCard icon={Store} tone="indigo" label="Subscriber shops" value={number(data.summary.shops)} />
              <StatCard icon={CircleCheck} tone="emerald" label="Active" value={number(data.summary.active)} />
              <StatCard icon={Clock} tone="amber" label="Pending / expired" value={number(data.summary.pending + data.summary.expired)} />
              <StatCard icon={BadgeIndianRupee} tone="violet" label="Collected (Razorpay)" value={money0(data.summary.collected)} />
            </div>

            <section className="card">
              <div className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
                <SearchInput value={q} onChange={setQ} placeholder="Search shop, owner, email, phone, city…" className="md:flex-1" />
                <Segmented value={filter} onChange={setFilter} options={FILTERS} />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-ink-50 text-left text-xs text-ink-500 uppercase">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Shop</th>
                      <th className="px-4 py-3 font-semibold">Plan</th>
                      <th className="px-4 py-3 font-semibold">Valid till</th>
                      <th className="px-4 py-3 text-right font-semibold">Paid</th>
                      <th className="px-4 py-3 text-right font-semibold">Usage</th>
                      <th className="px-4 py-3 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-100">
                    {rows.map((s) => (
                      <tr key={s._id} className="align-top">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-ink-900">
                            {s.name} {s.isDemo && <Badge className="ml-1">Demo</Badge>}
                          </p>
                          <p className="text-xs text-ink-500">{[s.ownerName, s.email, s.phone, s.city].filter(Boolean).join(' · ')}</p>
                          <p className="text-xs text-ink-400">Joined {date(s.createdAt)}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium">{s.planName}</p>
                          <Badge color={STATUS[s.status]} dot className="mt-1 capitalize">
                            {s.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <p>{date(s.currentPeriodEnd)}</p>
                          {s.status === 'active' && <p className="text-xs text-ink-400">{s.daysLeft} days left</p>}
                        </td>
                        <td className="num px-4 py-3 text-right">
                          <p className="font-semibold">{money0(s.paidTotal)}</p>
                          {s.lastPayment && <p className="text-xs text-ink-400">last {date(s.lastPayment.paidAt)}</p>}
                        </td>
                        <td className="num px-4 py-3 text-right text-xs text-ink-500">
                          <p>{number(s.products)} products</p>
                          <p>{number(s.sales)} bills · {number(s.users)} users</p>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-2">
                            <Button size="sm" variant="outline" icon={CalendarPlus} disabled={busy === s._id || s.isDemo} onClick={() => update(s, { extendMonths: 1 }, `${s.name}: plan extended by 1 month`)}>
                              +1 month
                            </Button>
                            {s.status === 'suspended' ? (
                              <Button size="sm" variant="outline" icon={CircleCheck} disabled={busy === s._id} onClick={() => update(s, { isActive: true }, `${s.name} reactivated`)}>
                                Reactivate
                              </Button>
                            ) : (
                              <Button size="sm" variant="danger-outline" icon={CircleSlash} disabled={busy === s._id || s.isDemo} onClick={() => window.confirm(`Suspend ${s.name}? Its users will not be able to sign in.`) && update(s, { isActive: false }, `${s.name} suspended`)}>
                                Suspend
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {!rows.length && (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-ink-400">
                          No shops match.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
