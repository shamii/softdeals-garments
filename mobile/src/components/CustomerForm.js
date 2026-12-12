import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { toast } from './Toast';
import { Button, Checkbox, Field, Input, Sheet } from './ui';

const blank = { name: '', mobile: '', email: '', address: '', notes: '', whatsappOptIn: false };

/** Add or edit a customer in a bottom sheet. Calls onSaved(customer). */
export default function CustomerForm({ visible, customer, onClose, onSaved }) {
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset the form each time the sheet opens
    setErrors({});
    setForm(
      customer
        ? { name: customer.name, mobile: customer.mobile, email: customer.email || '', address: customer.address || '', notes: customer.notes || '', whatsappOptIn: !!customer.whatsappOptIn }
        : blank
    );
  }, [visible, customer]);

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    const e = {};
    if (form.name.trim().length < 2) e.name = 'Enter the customer name';
    if (!/^\d{10,15}$/.test(form.mobile)) e.mobile = 'Mobile must be 10-15 digits';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const body = { ...form, name: form.name.trim(), email: form.email.trim(), address: form.address.trim(), notes: form.notes.trim() };
      const res = customer ? await api.put(`/customers/${customer._id}`, body) : await api.post('/customers', body);
      toast.success(res.message || 'Customer saved');
      onSaved?.(res.data);
      onClose();
    } catch (err) {
      toast.error(err.message);
      if (Array.isArray(err.details)) setErrors(Object.fromEntries(err.details.filter((d) => d.field).map((d) => [d.field, d.message])));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={customer ? 'Edit customer' : 'Add customer'} footer={<Button title={customer ? 'Save changes' : 'Add customer'} icon="checkmark" onPress={save} loading={busy} />}>
      <Field label="Name *" error={errors.name}>
        <Input value={form.name} onChangeText={set('name')} placeholder="Full name" />
      </Field>
      <Field label="Mobile *" error={errors.mobile}>
        <Input value={form.mobile} onChangeText={(v) => set('mobile')(v.replace(/\D/g, '').slice(0, 15))} keyboardType="phone-pad" placeholder="10-digit mobile" />
      </Field>
      <Field label="Email" error={errors.email}>
        <Input value={form.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" />
      </Field>
      <Field label="Address" error={errors.address}>
        <Input value={form.address} onChangeText={set('address')} multiline />
      </Field>
      <Field label="Notes" error={errors.notes}>
        <Input value={form.notes} onChangeText={set('notes')} multiline placeholder="Sizes, preferences…" />
      </Field>
      <Checkbox value={form.whatsappOptIn} onChange={set('whatsappOptIn')} label="Agreed to receive offers on WhatsApp" hint="Tick only after the customer has said yes." />
    </Sheet>
  );
}
