import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Pencil, Plus, Trash2, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { errorMessage } from '../api/client';
import { useApi, useDebounce } from '../hooks';
import { useAuth } from '../context/AuthContext';
import { Button, ConfirmDialog, EmptyState, ErrorState, Field, IconButton, Input, Loading, Modal, PageHeader, Pagination, SearchInput, Select, Textarea } from '../components/ui';
import { date, money, number } from '../utils/format';

export function CustomerForm({ open, onClose, customer, onSaved }) {
  const [form, setForm] = useState({ name: '', mobile: '', email: '', address: '', notes: '' });
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  useEffect(() => {
    if (open) {
      setForm(customer ? { name: customer.name, mobile: customer.mobile, email: customer.email || '', address: customer.address || '', notes: customer.notes || '' } : { name: '', mobile: '', email: '', address: '', notes: '' });
      setErrors({});
    }
  }, [open, customer]);
  const set = (k) => (e) => setForm({ ...form, [k]: k === 'mobile' ? e.target.value.replace(/\D/g, '') : e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (form.name.trim().length < 2) errs.name = 'Enter the customer name';
    if (!/^\d{10,15}$/.test(form.mobile)) errs.mobile = 'Enter a valid 10-digit mobile number';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const res = customer ? await api.put(`/customers/${customer._id}`, form) : await api.post('/customers', form);
      toast.success(res.data.message);
      onSaved?.(res.data.data);
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={customer ? 'Edit customer' : 'Add customer'}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="customer-form" loading={busy}>
            Save
          </Button>
        </>
      }
    >
      <form id="customer-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Name *" error={errors.name}>
          <Input value={form.name} onChange={set('name')} autoFocus />
        </Field>
        <Field label="Mobile number *" error={errors.mobile}>
          <Input value={form.mobile} onChange={set('mobile')} inputMode="numeric" maxLength={15} />
        </Field>
        <Field label="Email" className="sm:col-span-2">
          <Input type="email" value={form.email} onChange={set('email')} />
        </Field>
        <Field label="Address" className="sm:col-span-2">
          <Textarea value={form.address} onChange={set('address')} />
        </Field>
        <Field label="Notes" className="sm:col-span-2" hint="Preferences, sizes, etc.">
          <Input value={form.notes} onChange={set('notes')} />
        </Field>
      </form>
    </Modal>
  );
}

export default function Customers() {
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('recent');
  const [page, setPage] = useState(1);
  const q = useDebounce(search);
  const { data, meta, loading, error, reload } = useApi('/customers', { search: q, sort, page, limit: 20 });
  const [form, setForm] = useState({ open: false, customer: null });
  const [deleting, setDeleting] = useState(null);

  const remove = async () => {
    try {
      const res = await api.delete(`/customers/${deleting._id}`);
      toast.success(res.data.message);
      setDeleting(null);
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div>
      <PageHeader title="Customers" subtitle="Purchase history and loyalty points" actions={<Button variant="brand" icon={Plus} onClick={() => setForm({ open: true, customer: null })}>Add customer</Button>} />
      <div className="card">
        <div className="flex flex-col gap-3 border-b border-ink-100 p-4 sm:flex-row sm:items-center">
          <SearchInput value={search} onChange={(v) => (setSearch(v), setPage(1))} placeholder="Search name, mobile or email" className="sm:w-96" />
          <Select value={sort} onChange={(e) => setSort(e.target.value)} className="sm:ml-auto sm:w-48">
            <option value="recent">Recently purchased</option>
            <option value="spent">Top spenders</option>
            <option value="name">Name A–Z</option>
            <option value="newest">Newest added</option>
          </Select>
        </div>
        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : loading && !data ? (
          <Loading />
        ) : !data?.length ? (
          <EmptyState icon={Users} title={q ? 'No customers match' : 'No customers yet'} text="Customers are added here or automatically when you enter a mobile number while billing." />
        ) : (
          <div className="overflow-x-auto p-3">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Mobile</th>
                  <th className="text-right">Bills</th>
                  <th className="text-right">Total spent</th>
                  <th className="text-right">Points</th>
                  <th>Last purchase</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.map((c) => (
                  <tr key={c._id} className="cursor-pointer hover:[&>td]:bg-brand-100/50" onClick={() => navigate(`/customers/${c._id}`)}>
                    <td>
                      <p className="font-medium text-ink-900">{c.name}</p>
                      {c.email && <p className="text-xs text-ink-400">{c.email}</p>}
                    </td>
                    <td className="num text-ink-600">{c.mobile}</td>
                    <td className="num text-right">{number(c.totalPurchases)}</td>
                    <td className="num text-right font-medium">{money(c.totalSpent)}</td>
                    <td className="num text-right text-brand-700">{number(c.loyaltyPoints)}</td>
                    <td className="text-ink-500">{date(c.lastPurchaseAt)}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="flex justify-end gap-0.5">
                        <IconButton icon={Pencil} label="Edit" onClick={() => setForm({ open: true, customer: c })} />
                        {isAdmin && <IconButton icon={Trash2} label="Delete" className="hover:bg-red-50 hover:text-red-600" onClick={() => setDeleting(c)} />}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination meta={meta} onPage={setPage} />
      </div>
      <CustomerForm open={form.open} customer={form.customer} onClose={() => setForm({ open: false, customer: null })} onSaved={reload} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
        title="Delete customer?"
        confirmLabel="Delete"
        message={deleting && <p>Delete <b>{deleting.name}</b> ({deleting.mobile})? Customers with purchase history cannot be deleted.</p>}
      />
    </div>
  );
}
