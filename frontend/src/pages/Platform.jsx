import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BadgeIndianRupee, CalendarPlus, CircleCheck, CircleSlash, Clock, Gift, Hourglass, LogOut, Megaphone, Send, Settings2, Shirt, Store, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Loading, Modal, SearchInput, Segmented, Select, StatCard, Textarea, cx } from '../components/ui';
import { date, money0, number } from '../utils/format';

const STATUS = {
  active: { color: 'green', label: 'Active' },
  grace: { color: 'amber', label: 'Grace' },
  pending: { color: 'blue', label: 'Pending' },
  expired: { color: 'red', label: 'Expired' },
  suspended: { color: 'gray', label: 'Suspended' },
};
const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'ending', label: 'Ending ≤7d' },
  { value: 'grace', label: 'Grace' },
  { value: 'expired', label: 'Expired' },
  { value: 'pending', label: 'Pending' },
  { value: 'suspended', label: 'Suspended' },
];
const AUDIENCES = [
  { value: 'all', label: 'All subscribers' },
  { value: 'active', label: 'Active plans' },
  { value: 'grace', label: 'In grace period' },
  { value: 'expired', label: 'Expired plans' },
  { value: 'pending', label: 'Signed up, not paid' },
  { value: 'selected', label: 'Selected shops' },
];
const PLAN_OPTIONS = [
  { id: 'monthly', name: 'Monthly' },
  { id: 'quarterly', name: 'Quarterly' },
  { id: 'yearly', name: 'Yearly' },
];
const ACTIVITY = { grace: 'Grace', grace_removed: 'Grace removed', extend: 'Extended', suspend: 'Suspended', reactivate: 'Reactivated' };

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * Platform owner (super admin): subscribers, their plans, grace days, suspensions and offers.
 * Shop data (products, bills, stock, reports) stays private to each shop and is never shown here.
 */
export default function Platform() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState('shops');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [managing, setManaging] = useState(null);
  const [offerFor, setOfferFor] = useState(null); // preselect a shop in the offer form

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

  const doLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const shops = data?.data || [];
  const current = managing && shops.find((s) => s._id === managing);

  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-20 border-b border-ink-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
          <span className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-sky-500 via-blue-600 to-violet-600 text-white">
            <Shirt className="size-5" />
          </span>
          <div className="leading-tight">
            <p className="font-bold text-ink-900">Soft Deals · Super Admin</p>
            <p className="text-xs text-ink-400">Subscribers, plans &amp; offers</p>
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
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
              <StatCard icon={Store} tone="indigo" label="Subscribers" value={number(data.summary.shops)} />
              <StatCard icon={CircleCheck} tone="emerald" label="Active plans" value={number(data.summary.active)} footnote={data.summary.endingSoon ? `${data.summary.endingSoon} ending within 7 days` : undefined} />
              <StatCard icon={Hourglass} tone="amber" label="In grace" value={number(data.summary.grace)} />
              <StatCard icon={Clock} tone="pink" label="Expired / unpaid" value={number(data.summary.expired + data.summary.pending)} footnote={data.summary.suspended ? `${data.summary.suspended} suspended` : undefined} />
              <StatCard icon={BadgeIndianRupee} tone="violet" label="Collected" value={money0(data.summary.collected)} footnote="Razorpay payments" />
            </div>

            <Segmented
              value={tab}
              onChange={setTab}
              options={[
                { value: 'shops', label: 'Subscribers' },
                { value: 'offers', label: 'Offers' },
              ]}
            />

            {tab === 'shops' ? (
              <ShopsTable
                shops={shops}
                onManage={(s) => setManaging(s._id)}
                onOffer={(s) => {
                  setOfferFor(s._id);
                  setTab('offers');
                }}
              />
            ) : (
              <Offers shops={shops} preselect={offerFor} onUsed={() => setOfferFor(null)} />
            )}
          </>
        )}
      </main>

      {current && (
        <ManageShop
          shop={current}
          onClose={() => setManaging(null)}
          onChanged={load}
          onOffer={() => {
            setOfferFor(current._id);
            setManaging(null);
            setTab('offers');
          }}
        />
      )}
    </div>
  );
}

function ValidTill({ s }) {
  if (s.status === 'suspended') return <p className="text-xs text-ink-500">{s.suspendReason}</p>;
  return (
    <>
      <p>{s.currentPeriodEnd ? date(s.currentPeriodEnd) : '—'}</p>
      {s.status === 'grace' && <p className="text-xs font-medium text-amber-700">Grace till {date(s.graceUntil)}</p>}
      {['active', 'grace'].includes(s.status) && <p className={cx('text-xs', s.daysLeft <= 7 ? 'font-semibold text-amber-700' : 'text-ink-400')}>{plural(s.daysLeft, 'day')} left</p>}
    </>
  );
}

function ShopsTable({ shops, onManage, onOffer }) {
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    return shops.filter((s) => {
      const f = filter === 'all' || (filter === 'ending' ? s.status === 'active' && s.daysLeft <= 7 : s.status === filter);
      return f && (!term || [s.name, s.ownerName, s.email, s.phone, s.city].some((v) => v?.toLowerCase().includes(term)));
    });
  }, [shops, q, filter]);

  return (
    <section className="card">
      <div className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
        <SearchInput value={q} onChange={setQ} placeholder="Search shop, owner, email, phone, city…" className="lg:flex-1" />
        <div className="overflow-x-auto">
          <Segmented value={filter} onChange={setFilter} options={FILTERS} />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-ink-50 text-left text-xs text-ink-500 uppercase">
            <tr>
              <th className="px-4 py-3 font-semibold">Subscriber</th>
              <th className="px-4 py-3 font-semibold">Plan</th>
              <th className="px-4 py-3 font-semibold">Valid till</th>
              <th className="px-4 py-3 text-right font-semibold">Paid</th>
              <th className="px-4 py-3 text-right font-semibold">Users</th>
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
                  <Badge color={STATUS[s.status]?.color} dot className="mt-1">
                    {STATUS[s.status]?.label}
                  </Badge>
                </td>
                <td className="px-4 py-3">
                  <ValidTill s={s} />
                </td>
                <td className="num px-4 py-3 text-right">
                  <p className="font-semibold">{money0(s.paidTotal)}</p>
                  {s.lastPayment && <p className="text-xs text-ink-400">last {date(s.lastPayment.paidAt)}</p>}
                </td>
                <td className="num px-4 py-3 text-right text-ink-500">{number(s.users)}</td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="outline" icon={Gift} disabled={s.isDemo} onClick={() => onOffer(s)}>
                      Offer
                    </Button>
                    <Button size="sm" variant="brand" icon={Settings2} disabled={s.isDemo} onClick={() => onManage(s)}>
                      Manage
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
            {!rows.length && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-ink-400">
                  No subscribers match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ManageShop({ shop, onClose, onChanged, onOffer }) {
  const [busy, setBusy] = useState('');
  const [days, setDays] = useState('7');
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const suspended = shop.status === 'suspended';

  const act = async (key, body) => {
    setBusy(key);
    try {
      const res = await api.patch(`/platform/shops/${shop._id}`, body);
      toast.success(res.data.message);
      setNote('');
      setReason('');
      await onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy('');
    }
  };
  const graceDays = Number(days);
  const validDays = Number.isInteger(graceDays) && graceDays >= 1 && graceDays <= 90;

  return (
    <Modal open onClose={busy ? undefined : onClose} title={shop.name} subtitle={[shop.ownerName, shop.phone, shop.email].filter(Boolean).join(' · ')} size="lg">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl bg-ink-50 px-4 py-3 text-sm">
          <span>
            <span className="text-ink-400">Plan </span>
            <b>{shop.planName}</b>
          </span>
          <Badge color={STATUS[shop.status]?.color} dot>
            {STATUS[shop.status]?.label}
          </Badge>
          <span>
            <span className="text-ink-400">Paid till </span>
            <b>{shop.currentPeriodEnd ? date(shop.currentPeriodEnd) : 'never paid'}</b>
          </span>
          {shop.status === 'grace' && (
            <span className="text-amber-700">
              Grace till <b>{date(shop.graceUntil)}</b>
            </span>
          )}
        </div>

        {suspended ? (
          <section className="rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="text-sm font-semibold text-red-800">Suspended: {shop.suspendReason}</p>
            <p className="mt-1 text-xs text-red-700">Its users cannot sign in. Reactivating restores access with the same plan dates.</p>
            <Button className="mt-3" size="sm" icon={CircleCheck} loading={busy === 'reactivate'} disabled={Boolean(busy)} onClick={() => act('reactivate', { reactivate: true })}>
              Reactivate shop
            </Button>
          </section>
        ) : (
          <>
            <section>
              <h3 className="flex items-center gap-2 font-semibold text-ink-900">
                <Hourglass className="size-4 text-amber-500" /> Give grace days
              </h3>
              <p className="mt-0.5 text-xs text-ink-500">Free extra days after the plan ends, so the shop keeps working while they arrange payment. Grace ends as soon as they pay.</p>
              <div className="mt-3 flex flex-wrap items-end gap-2">
                {[3, 7, 15, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDays(String(d))}
                    className={cx('h-10 rounded-xl border px-3 text-sm font-medium', days === String(d) ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-ink-200 text-ink-600 hover:border-blue-300')}
                  >
                    {d} days
                  </button>
                ))}
                <Input type="number" min={1} max={90} value={days} onChange={(e) => setDays(e.target.value)} className="w-24" aria-label="Grace days" />
                <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" maxLength={120} className="min-w-40 flex-1" />
                <Button icon={Hourglass} loading={busy === 'grace'} disabled={Boolean(busy) || !validDays} onClick={() => act('grace', { graceDays, ...(note.trim() && { note: note.trim() }) })}>
                  Give {validDays ? plural(graceDays, 'day') : 'days'}
                </Button>
              </div>
              {shop.status === 'grace' && (
                <button type="button" className="mt-2 text-xs font-semibold text-red-600 underline" disabled={Boolean(busy)} onClick={() => act('removeGrace', { removeGrace: true })}>
                  Remove grace days now
                </button>
              )}
            </section>

            <section>
              <h3 className="flex items-center gap-2 font-semibold text-ink-900">
                <CalendarPlus className="size-4 text-emerald-600" /> Extend plan (paid offline / complimentary)
              </h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {[1, 3, 12].map((m) => (
                  <Button key={m} variant="outline" size="sm" loading={busy === `extend${m}`} disabled={Boolean(busy)} onClick={() => act(`extend${m}`, { extendMonths: m, ...(note.trim() && { note: note.trim() }) })}>
                    +{plural(m, 'month')}
                  </Button>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-red-100 p-4">
              <h3 className="flex items-center gap-2 font-semibold text-red-700">
                <CircleSlash className="size-4" /> Suspend plan
              </h3>
              <p className="mt-0.5 text-xs text-ink-500">The shop&apos;s users are signed out and see this reason when they try to sign in. Their data is kept.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason, e.g. Payment dispute" maxLength={200} className="min-w-52 flex-1" />
                <Button
                  variant="danger"
                  icon={CircleSlash}
                  loading={busy === 'suspend'}
                  disabled={Boolean(busy) || reason.trim().length < 3}
                  onClick={() => window.confirm(`Suspend ${shop.name}?`) && act('suspend', { suspend: reason.trim() })}
                >
                  Suspend
                </Button>
              </div>
            </section>
          </>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-ink-100 pt-4">
          <h3 className="font-semibold text-ink-900">Activity</h3>
          <Button size="sm" variant="outline" icon={Gift} onClick={onOffer}>
            Send an offer
          </Button>
        </div>
        {shop.activity?.length ? (
          <ul className="space-y-2 text-sm">
            {shop.activity.map((a, i) => (
              <li key={i} className="flex gap-3">
                <span className="w-24 shrink-0 text-xs text-ink-400">{date(a.at)}</span>
                <span>
                  <b className="text-ink-800">{ACTIVITY[a.type]}</b> <span className="text-ink-500">{a.note}</span>
                  {a.by && <span className="text-xs text-ink-400"> · {a.by}</span>}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-400">No actions yet.</p>
        )}
      </div>
    </Modal>
  );
}

const BLANK = { title: '', message: '', discountPercent: '0', plans: [], audience: 'all', validDays: '7' };

function Offers({ shops, preselect, onUsed }) {
  const [offers, setOffers] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState(BLANK);
  const [picked, setPicked] = useState([]);
  const [q, setQ] = useState('');
  const [sending, setSending] = useState(false);
  const [ending, setEnding] = useState('');

  const load = useCallback(async () => {
    try {
      setError('');
      setOffers((await api.get('/platform/offers')).data.data);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (!preselect) return;
    setForm((f) => ({ ...f, audience: 'selected' }));
    setPicked([preselect]);
    onUsed();
  }, [preselect, onUsed]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const subscribers = shops.filter((s) => !s.isDemo);
  const recipients = form.audience === 'selected' ? picked.length : subscribers.filter((s) => s.status !== 'suspended' && (form.audience === 'all' || s.status === form.audience)).length;
  const discount = Number(form.discountPercent) || 0;
  const pickList = subscribers.filter((s) => !q.trim() || [s.name, s.ownerName, s.phone, s.city].some((v) => v?.toLowerCase().includes(q.trim().toLowerCase())));
  const togglePlan = (id) => setForm((f) => ({ ...f, plans: f.plans.includes(id) ? f.plans.filter((x) => x !== id) : [...f.plans, id] }));
  const togglePick = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const send = async (e) => {
    e.preventDefault();
    if (!window.confirm(`Send "${form.title}" to ${plural(recipients, 'shop')}?`)) return;
    setSending(true);
    try {
      const body = { ...form, discountPercent: discount, validDays: Number(form.validDays), ...(form.audience === 'selected' && { shopIds: picked }) };
      const res = await api.post('/platform/offers', body);
      toast.success(res.data.message);
      setForm(BLANK);
      setPicked([]);
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const end = async (o) => {
    if (!window.confirm(`End "${o.title}" now? Shops will stop seeing it and its discount.`)) return;
    setEnding(o._id);
    try {
      await api.post(`/platform/offers/${o._id}/end`);
      toast.success('Offer ended');
      await load();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setEnding('');
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <Card title="Send an offer" accent="pink" className="lg:col-span-2">
        <form onSubmit={send} className="space-y-4">
          <Field label="Title">
            <Input value={form.title} onChange={set('title')} placeholder="Diwali offer: 20% off yearly" maxLength={80} required />
          </Field>
          <Field label="Message" hint="Shown inside the shop's app until the offer ends.">
            <Textarea value={form.message} onChange={set('message')} placeholder="Renew your yearly plan before 31 Oct and save 20%." maxLength={600} required rows={3} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Plan discount %" hint="0 = message only">
              <Input type="number" min={0} max={90} value={form.discountPercent} onChange={set('discountPercent')} />
            </Field>
            <Field label="Valid for">
              <Select value={form.validDays} onChange={set('validDays')}>
                {[3, 7, 15, 30, 60, 90].map((d) => (
                  <option key={d} value={d}>
                    {d} days
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {discount > 0 && (
            <div>
              <span className="label">Discount applies to</span>
              <div className="flex flex-wrap gap-2">
                {PLAN_OPTIONS.map((p) => (
                  <label key={p.id} className={cx('flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm', form.plans.includes(p.id) ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-ink-200 text-ink-600')}>
                    <input type="checkbox" className="accent-blue-600" checked={form.plans.includes(p.id)} onChange={() => togglePlan(p.id)} />
                    {p.name}
                  </label>
                ))}
              </div>
              <p className="mt-1 text-xs text-ink-400">{form.plans.length ? 'Only the ticked plans are discounted.' : 'None ticked: every plan is discounted.'}</p>
            </div>
          )}
          <Field label="Send to">
            <Select value={form.audience} onChange={set('audience')}>
              {AUDIENCES.map((a) => (
                <option key={a.value} value={a.value}>
                  {a.label}
                </option>
              ))}
            </Select>
          </Field>
          {form.audience === 'selected' && (
            <div className="rounded-xl border border-ink-100">
              <div className="border-b border-ink-100 p-2">
                <SearchInput value={q} onChange={setQ} placeholder="Find a shop…" />
              </div>
              <ul className="max-h-52 divide-y divide-ink-50 overflow-y-auto">
                {pickList.map((s) => (
                  <li key={s._id}>
                    <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-ink-50">
                      <input type="checkbox" className="accent-blue-600" checked={picked.includes(s._id)} onChange={() => togglePick(s._id)} />
                      <span className="min-w-0 flex-1 truncate">
                        <b className="text-ink-800">{s.name}</b> <span className="text-xs text-ink-400">{s.city}</span>
                      </span>
                      <Badge color={STATUS[s.status]?.color}>{STATUS[s.status]?.label}</Badge>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="flex items-center gap-2 text-sm text-ink-600">
            <Users className="size-4 text-ink-400" /> Reaches <b>{plural(recipients, 'shop')}</b>
            {form.audience !== 'selected' && <span className="text-xs text-ink-400">(suspended shops excluded)</span>}
          </p>
          <Button type="submit" variant="brand" icon={Send} className="w-full" loading={sending} disabled={!recipients}>
            Send offer
          </Button>
        </form>
      </Card>

      <Card title="Sent offers" className="lg:col-span-3" bodyClass="p-0">
        {error ? (
          <ErrorState message={error} onRetry={load} />
        ) : !offers ? (
          <Loading />
        ) : !offers.length ? (
          <EmptyState icon={Megaphone} title="No offers yet" text="Offers you send appear here with how many shops used them." />
        ) : (
          <ul className="divide-y divide-ink-100">
            {offers.map((o) => (
              <li key={o._id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink-900">
                    {o.title}
                    {o.discountPercent > 0 && <span className="ml-2 rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white">{o.discountPercent}% OFF</span>}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-sm text-ink-500">{o.message}</p>
                  <p className="mt-1 text-xs text-ink-400">
                    {AUDIENCES.find((a) => a.value === o.audience)?.label} · {plural(o.recipients, 'shop')}
                    {o.discountPercent > 0 && ` · ${o.plans?.length ? o.plans.join(', ') : 'all plans'}`} · sent {date(o.createdAt)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3 sm:flex-col sm:items-end">
                  {o.isLive ? (
                    <Badge color="green" dot>
                      Live till {date(o.validUntil)}
                    </Badge>
                  ) : (
                    <Badge>{o.endedAt ? `Ended ${date(o.endedAt)}` : `Expired ${date(o.validUntil)}`}</Badge>
                  )}
                  <p className="text-xs text-ink-500">
                    {plural(o.redeemed, 'payment')}
                    {o.redeemed > 0 && ` · ${money0(o.redeemedAmount)}`}
                  </p>
                  {o.isLive && (
                    <Button size="sm" variant="danger-outline" loading={ending === o._id} onClick={() => end(o)}>
                      End now
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
