import { useEffect, useState } from 'react';
import { ImagePlus, KeyRound, Save, Store } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { errorMessage, fileUrl, toFormData } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Button, Card, Field, Input, Select, Textarea } from '../components/ui';

function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-ink-100 p-4">
      <span>
        <span className="block text-sm font-medium text-ink-800">{label}</span>
        {hint && <span className="text-xs text-ink-400">{hint}</span>}
      </span>
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="relative h-6 w-11 shrink-0 rounded-full bg-ink-200 transition peer-checked:bg-brand-600 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
    </label>
  );
}

function ShopSettings() {
  const { settings, setSettings, isAdmin } = useAuth();
  const [form, setForm] = useState(null);
  const [logo, setLogo] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (settings) setForm({ ...settings });
  }, [settings]);
  if (!form) return null;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const fields = ['shopName', 'tagline', 'address', 'phone', 'email', 'gstin', 'gstEnabled', 'gstRate', 'invoicePrefix', 'invoiceFooter', 'returnPolicy', 'defaultPrintFormat', 'loyaltyEnabled', 'loyaltyAmountPerPoint', 'defaultLowStockThreshold', 'whatsappCountryCode'];
      const payload = Object.fromEntries(fields.map((k) => [k, form[k] ?? '']));
      const res = await api.put('/settings', toFormData({ ...payload, logo: logo || undefined }));
      setSettings(res.data.data);
      setLogo(null);
      toast.success(res.data.message);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const preview = logo ? URL.createObjectURL(logo) : fileUrl(form.logo);

  return (
    <form onSubmit={save} className="space-y-5">
      <Card title={<h2 className="flex items-center gap-2 text-base font-semibold"><Store className="size-4" /> Shop profile (shown on invoices)</h2>}>
        <fieldset disabled={!isAdmin} className="grid gap-4 md:grid-cols-[140px_1fr]">
          <label className="relative grid aspect-square cursor-pointer place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-ink-200 bg-ink-50 text-xs text-ink-400 hover:border-brand-300">
            {preview ? <img src={preview} alt="Logo" className="absolute inset-0 size-full object-contain p-2" /> : <span className="flex flex-col items-center gap-1"><ImagePlus className="size-6" /> Logo</span>}
            <input type="file" accept="image/*" className="hidden" onChange={(e) => setLogo(e.target.files?.[0] || null)} />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Shop name *">
              <Input value={form.shopName} onChange={set('shopName')} required />
            </Field>
            <Field label="Tagline">
              <Input value={form.tagline} onChange={set('tagline')} />
            </Field>
            <Field label="Address" className="sm:col-span-2">
              <Textarea value={form.address} onChange={set('address')} rows={2} />
            </Field>
            <Field label="Phone">
              <Input value={form.phone} onChange={set('phone')} />
            </Field>
            <Field label="Email">
              <Input type="email" value={form.email} onChange={set('email')} />
            </Field>
            <Field label="GSTIN" hint="15 characters, leave empty if not registered">
              <Input value={form.gstin} onChange={set('gstin')} maxLength={15} className="uppercase" />
            </Field>
          </div>
        </fieldset>
      </Card>

      <Card title="Billing & invoices">
        <fieldset disabled={!isAdmin} className="grid gap-4 md:grid-cols-2">
          <Toggle checked={form.gstEnabled} onChange={(v) => setForm({ ...form, gstEnabled: v })} label="Apply GST by default" hint="Can be switched off per bill in the POS" />
          <Field label="Default GST rate (%)" hint="Split equally into CGST + SGST">
            <Input type="number" min="0" max="28" step="0.5" value={form.gstRate} onChange={set('gstRate')} />
          </Field>
          <Field label="Invoice number prefix" hint={`Next invoices look like ${form.invoicePrefix || 'INV'}-${new Date().getFullYear()}-000123`}>
            <Input value={form.invoicePrefix} onChange={set('invoicePrefix')} maxLength={8} className="uppercase" />
          </Field>
          <Field label="Default print format">
            <Select value={form.defaultPrintFormat} onChange={set('defaultPrintFormat')}>
              <option value="thermal">80mm thermal receipt</option>
              <option value="a4">A4 invoice</option>
            </Select>
          </Field>
          <Field label="Thank-you message">
            <Input value={form.invoiceFooter} onChange={set('invoiceFooter')} />
          </Field>
          <Field label="Return / exchange policy">
            <Input value={form.returnPolicy} onChange={set('returnPolicy')} />
          </Field>
        </fieldset>
      </Card>

      <Card title="Loyalty & stock">
        <fieldset disabled={!isAdmin} className="grid gap-4 md:grid-cols-3">
          <Toggle checked={form.loyaltyEnabled} onChange={(v) => setForm({ ...form, loyaltyEnabled: v })} label="Loyalty points" hint="Earned on bills with a customer" />
          <Field label="₹ spent per 1 point">
            <Input type="number" min="1" value={form.loyaltyAmountPerPoint} onChange={set('loyaltyAmountPerPoint')} />
          </Field>
          <Field label="Default low-stock alert level" hint="Used for new products">
            <Input type="number" min="0" value={form.defaultLowStockThreshold} onChange={set('defaultLowStockThreshold')} />
          </Field>
        </fieldset>
      </Card>

      <Card title="WhatsApp offers">
        <fieldset disabled={!isAdmin} className="grid gap-4 md:grid-cols-3">
          <Field label="Country calling code" hint="Added to 10-digit mobile numbers, e.g. 91 for India">
            <Input inputMode="numeric" maxLength={4} value={form.whatsappCountryCode ?? '91'} onChange={(e) => setForm({ ...form, whatsappCountryCode: e.target.value.replace(/\D/g, '') })} />
          </Field>
        </fieldset>
      </Card>

      {isAdmin && (
        <div className="flex justify-end">
          <Button type="submit" icon={Save} loading={busy}>
            Save settings
          </Button>
        </div>
      )}
    </form>
  );
}

function PasswordForm() {
  const { replaceToken } = useAuth();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (form.newPassword !== form.confirm) return toast.error('New passwords do not match');
    setBusy(true);
    try {
      const res = await api.put('/auth/password', { currentPassword: form.currentPassword, newPassword: form.newPassword });
      replaceToken(res.data.token);
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
      toast.success('Password updated. Other sessions were signed out.');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title={<h2 className="flex items-center gap-2 text-base font-semibold"><KeyRound className="size-4" /> Change password</h2>}>
      <form onSubmit={submit} className="grid gap-4 md:grid-cols-4 md:items-end">
        <Field label="Current password">
          <Input type="password" autoComplete="current-password" required value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} />
        </Field>
        <Field label="New password" hint="8+ chars, a letter and a number">
          <Input type="password" autoComplete="new-password" required minLength={8} value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} />
        </Field>
        <Field label="Confirm new password">
          <Input type="password" autoComplete="new-password" required value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} />
        </Field>
        <Button type="submit" variant="outline" loading={busy} className="md:mb-[18px]">
          Update password
        </Button>
      </form>
    </Card>
  );
}

export default function SettingsPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink-900 sm:text-[28px]">Settings</h1>
        <p className="mt-1 text-sm text-ink-500">Shop details, billing preferences and your account</p>
      </div>
      <ShopSettings />
      <PasswordForm />
    </div>
  );
}
