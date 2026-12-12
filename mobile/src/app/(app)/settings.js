import { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { api, fileUrl, getApiUrl } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { toast } from '../../components/Toast';
import { Button, Card, Field, Input, KeyboardView, Muted, Row, Screen, Segmented, Toggle } from '../../components/ui';
import { colors, ink } from '../../lib/theme';

const TEXT_FIELDS = ['shopName', 'tagline', 'address', 'phone', 'email', 'gstin', 'invoicePrefix', 'invoiceFooter', 'returnPolicy', 'whatsappCountryCode'];
const NUM_FIELDS = ['gstRate', 'loyaltyAmountPerPoint', 'defaultLowStockThreshold'];

const toForm = (s) => ({
  ...Object.fromEntries(TEXT_FIELDS.map((k) => [k, s?.[k] ?? ''])),
  ...Object.fromEntries(NUM_FIELDS.map((k) => [k, s?.[k] != null ? String(s[k]) : ''])),
  gstEnabled: !!s?.gstEnabled,
  loyaltyEnabled: !!s?.loyaltyEnabled,
  defaultPrintFormat: s?.defaultPrintFormat || 'thermal',
});

function ShopSettings() {
  const { settings, setSettings } = useAuth();
  const [form, setForm] = useState(() => toForm(settings));
  const [logo, setLogo] = useState(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- refill the form when saved settings change
    setForm(toForm(settings));
  }, [settings]);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const pickLogo = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return toast.error('Photo access is needed to choose a logo');
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (r.canceled || !r.assets?.length) return;
    const a = r.assets[0];
    if (a.fileSize && a.fileSize > 2 * 1024 * 1024) return toast.error('Logo is larger than 2 MB');
    setLogo(a);
    setRemoveLogo(false);
  };

  const save = async () => {
    setBusy(true);
    setErrors({});
    try {
      const fields = {
        ...Object.fromEntries(TEXT_FIELDS.map((k) => [k, String(form[k]).trim()])),
        ...Object.fromEntries(NUM_FIELDS.map((k) => [k, form[k] || '0'])),
        gstEnabled: String(form.gstEnabled),
        loyaltyEnabled: String(form.loyaltyEnabled),
        defaultPrintFormat: form.defaultPrintFormat,
        ...(removeLogo && !logo && { removeLogo: 'true' }),
        ...(logo && { logo: { uri: logo.uri, name: logo.fileName || `logo-${Date.now()}.png`, type: logo.mimeType || 'image/png' } }),
      };
      if (!fields.loyaltyAmountPerPoint || Number(fields.loyaltyAmountPerPoint) < 1) fields.loyaltyAmountPerPoint = '1';
      const res = await api.upload('PUT', '/settings', fields);
      setSettings(res.data);
      setLogo(null);
      setRemoveLogo(false);
      toast.success(res.message || 'Settings saved');
    } catch (err) {
      toast.error(err.message);
      if (Array.isArray(err.details)) setErrors(Object.fromEntries(err.details.filter((d) => d.field).map((d) => [d.field, d.message])));
    } finally {
      setBusy(false);
    }
  };

  const logoUri = logo?.uri || (!removeLogo && settings?.logo ? fileUrl(settings.logo) : null);

  return (
    <>
      <Card accent="violet" title="Shop details">
        <Row gap={14} style={{ marginBottom: 14 }}>
          <View style={{ width: 72, height: 72, borderRadius: 14, backgroundColor: ink[100], overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
            {logoUri ? <Image source={{ uri: logoUri }} style={{ width: '100%', height: '100%' }} resizeMode="contain" /> : <Text style={{ color: ink[400], fontSize: 12 }}>No logo</Text>}
          </View>
          <View style={{ flex: 1, gap: 8 }}>
            <Button title="Choose logo" icon="image-outline" size="sm" variant="outline" onPress={pickLogo} />
            {!!logoUri && <Button title="Remove logo" icon="trash-outline" size="sm" variant="danger-outline" onPress={() => (setLogo(null), setRemoveLogo(true))} />}
          </View>
        </Row>
        <Field label="Shop name" error={errors.shopName}>
          <Input value={form.shopName} onChangeText={set('shopName')} />
        </Field>
        <Field label="Tagline" error={errors.tagline}>
          <Input value={form.tagline} onChangeText={set('tagline')} />
        </Field>
        <Field label="Address" error={errors.address}>
          <Input value={form.address} onChangeText={set('address')} multiline />
        </Field>
        <Row gap={10}>
          <Field label="Phone" error={errors.phone} style={{ flex: 1 }}>
            <Input value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" />
          </Field>
          <Field label="WhatsApp country code" error={errors.whatsappCountryCode} style={{ flex: 1 }}>
            <Input value={form.whatsappCountryCode} onChangeText={(v) => set('whatsappCountryCode')(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" placeholder="91" />
          </Field>
        </Row>
        <Field label="Email" error={errors.email}>
          <Input value={form.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" />
        </Field>
        <Field label="GSTIN" error={errors.gstin} style={{ marginBottom: 0 }}>
          <Input value={form.gstin} onChangeText={(v) => set('gstin')(v.toUpperCase())} autoCapitalize="characters" maxLength={15} />
        </Field>
      </Card>

      <Card accent="emerald" title="Billing">
        <Toggle value={form.gstEnabled} onChange={set('gstEnabled')} label="Charge GST by default" hint="Can be switched off on each bill" />
        <Row gap={10} style={{ marginTop: 12 }}>
          <Field label="GST rate (%)" error={errors.gstRate} style={{ flex: 1 }}>
            <Input value={form.gstRate} onChangeText={(v) => set('gstRate')(v.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" />
          </Field>
          <Field label="Invoice prefix" error={errors.invoicePrefix} style={{ flex: 1 }}>
            <Input value={form.invoicePrefix} onChangeText={(v) => set('invoicePrefix')(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))} autoCapitalize="characters" />
          </Field>
        </Row>
        <Field label="Default print format">
          <Segmented value={form.defaultPrintFormat} onChange={set('defaultPrintFormat')} options={[{ value: 'thermal', label: 'Thermal 80mm' }, { value: 'a4', label: 'A4' }]} />
        </Field>
        <Field label="Invoice footer" error={errors.invoiceFooter}>
          <Input value={form.invoiceFooter} onChangeText={set('invoiceFooter')} />
        </Field>
        <Field label="Return policy" error={errors.returnPolicy}>
          <Input value={form.returnPolicy} onChangeText={set('returnPolicy')} multiline />
        </Field>
        <Field label="Default low-stock alert level" error={errors.defaultLowStockThreshold} style={{ marginBottom: 0 }}>
          <Input value={form.defaultLowStockThreshold} onChangeText={(v) => set('defaultLowStockThreshold')(v.replace(/\D/g, ''))} keyboardType="number-pad" />
        </Field>
      </Card>

      <Card accent="amber" title="Loyalty points">
        <Toggle value={form.loyaltyEnabled} onChange={set('loyaltyEnabled')} label="Give loyalty points" hint="Customers earn points on every bill" />
        {form.loyaltyEnabled && (
          <Field label="Rupees spent for 1 point" error={errors.loyaltyAmountPerPoint} style={{ marginTop: 12, marginBottom: 0 }}>
            <Input value={form.loyaltyAmountPerPoint} onChangeText={(v) => set('loyaltyAmountPerPoint')(v.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" />
          </Field>
        )}
      </Card>

      <Button title="Save shop settings" icon="checkmark" size="lg" loading={busy} onPress={save} style={{ marginBottom: 14 }} />
    </>
  );
}

function PasswordCard() {
  const { replaceToken } = useAuth();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    setError('');
    if (form.newPassword.length < 8 || !/[A-Za-z]/.test(form.newPassword) || !/\d/.test(form.newPassword)) return setError('Use at least 8 characters with a letter and a number');
    if (form.newPassword !== form.confirm) return setError('The new passwords do not match');
    setBusy(true);
    try {
      const res = await api.put('/auth/password', { currentPassword: form.currentPassword, newPassword: form.newPassword });
      if (res.token) await replaceToken(res.token);
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
      toast.success(res.message || 'Password changed');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card accent="sky" title="Change password">
      <Field label="Current password">
        <Input value={form.currentPassword} onChangeText={set('currentPassword')} secureTextEntry autoCapitalize="none" />
      </Field>
      <Field label="New password" hint="At least 8 characters, with a letter and a number">
        <Input value={form.newPassword} onChangeText={set('newPassword')} secureTextEntry autoCapitalize="none" />
      </Field>
      <Field label="Confirm new password" error={error}>
        <Input value={form.confirm} onChangeText={set('confirm')} secureTextEntry autoCapitalize="none" />
      </Field>
      <Button title="Change password" icon="key-outline" variant="outline" loading={busy} disabled={!form.currentPassword || !form.newPassword} onPress={save} />
    </Card>
  );
}

export default function Settings() {
  const { isAdmin } = useAuth();
  return (
    <KeyboardView>
      <Screen>
        {isAdmin ? <ShopSettings /> : <Muted style={{ marginBottom: 12 }}>Shop settings can be changed by an admin.</Muted>}
        <PasswordCard />
        <Muted style={{ textAlign: 'center', color: colors.faint }}>Connected to {getApiUrl()}</Muted>
      </Screen>
    </KeyboardView>
  );
}
