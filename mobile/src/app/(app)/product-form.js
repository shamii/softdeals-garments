import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { api, fileUrl } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useApi } from '../../lib/hooks';
import { SIZES } from '../../lib/format';
import { toast } from '../../components/Toast';
import { Button, Card, Chip, ErrorState, Field, Input, KeyboardView, Loading, Muted, Row, Screen } from '../../components/ui';
import { colors, ink } from '../../lib/theme';

const num = (v) => String(v).replace(/[^0-9.]/g, '');
const blank = (threshold = 5) => ({ name: '', category: '', brand: '', size: 'M', color: '', purchasePrice: '', sellingPrice: '', discount: '', quantity: '', lowStockThreshold: String(threshold), description: '' });

/** Add a product, or edit one with ?id=... (admin). Mirrors the web product form. */
export default function ProductForm() {
  const { id } = useLocalSearchParams();
  const editing = Boolean(id);
  const router = useRouter();
  const { settings } = useAuth();
  const { data: product, loading, error, reload } = useApi(editing ? `/products/${id}` : null);
  const { data: categories } = useApi('/products/categories');
  const [form, setForm] = useState(blank(settings?.defaultLowStockThreshold ?? 5));
  const [image, setImage] = useState(null); // picked asset
  const [removeImage, setRemoveImage] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (product)
      // eslint-disable-next-line react-hooks/set-state-in-effect -- fill the form once the product loads
      setForm({
        name: product.name,
        category: product.category,
        brand: product.brand || '',
        size: product.size,
        color: product.color || '',
        purchasePrice: String(product.purchasePrice),
        sellingPrice: String(product.sellingPrice),
        discount: product.discount ? String(product.discount) : '',
        quantity: String(product.quantity),
        lowStockThreshold: String(product.lowStockThreshold),
        description: product.description || '',
      });
  }, [product]);

  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const pick = async (fromCamera) => {
    const perm = fromCamera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return toast.error(fromCamera ? 'Camera permission is needed to take a photo' : 'Photo access is needed to choose an image');
    const opts = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 };
    const result = fromCamera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (result.canceled || !result.assets?.length) return;
    const a = result.assets[0];
    if (a.fileSize && a.fileSize > 2 * 1024 * 1024) return toast.error('Image is larger than 2 MB. Choose a smaller one.');
    setImage(a);
    setRemoveImage(false);
  };

  const validate = () => {
    const e = {};
    if (form.name.trim().length < 2) e.name = 'Enter the product name';
    if (!form.category.trim()) e.category = 'Enter a category';
    if (form.purchasePrice === '' || Number.isNaN(Number(form.purchasePrice))) e.purchasePrice = 'Enter the purchase price';
    if (form.sellingPrice === '' || Number.isNaN(Number(form.sellingPrice))) e.sellingPrice = 'Enter the selling price';
    if (form.discount !== '' && (Number(form.discount) < 0 || Number(form.discount) > 100)) e.discount = 'Discount is a percentage (0-100)';
    setErrors(e);
    return !Object.keys(e).length;
  };

  const save = async () => {
    if (!validate()) return toast.error('Please fix the highlighted fields');
    setBusy(true);
    try {
      const fields = {
        name: form.name.trim(),
        category: form.category.trim(),
        brand: form.brand.trim(),
        size: form.size,
        color: form.color.trim(),
        purchasePrice: form.purchasePrice,
        sellingPrice: form.sellingPrice,
        discount: form.discount || '0',
        lowStockThreshold: form.lowStockThreshold || '0',
        description: form.description.trim(),
        ...(!editing && { quantity: form.quantity || '0' }),
        ...(editing && removeImage && !image && { removeImage: 'true' }),
        ...(image && { image: { uri: image.uri, name: image.fileName || `product-${Date.now()}.jpg`, type: image.mimeType || 'image/jpeg' } }),
      };
      const res = editing ? await api.upload('PUT', `/products/${id}`, fields) : await api.upload('POST', '/products', fields);
      toast.success(res.message);
      if (editing) router.back();
      else router.replace(`/product/${res.data._id}`);
    } catch (err) {
      toast.error(err.message);
      if (Array.isArray(err.details)) setErrors(Object.fromEntries(err.details.filter((d) => d.field).map((d) => [d.field, d.message])));
    } finally {
      setBusy(false);
    }
  };

  if (editing && error && !product) return <ErrorState message={error} onRetry={reload} />;
  if (editing && loading && !product) return <Loading />;

  const currentImage = image?.uri || (!removeImage && product?.image ? fileUrl(product.image) : null);

  return (
    <KeyboardView>
      <Stack.Screen options={{ title: editing ? `Edit ${product?.code || 'product'}` : 'Add product' }} />
      <Screen>
        <Card accent="violet" title="Photo">
          <Row gap={14}>
            <View style={{ width: 96, height: 96, borderRadius: 14, backgroundColor: ink[100], overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
              {currentImage ? <Image source={{ uri: currentImage }} style={{ width: '100%', height: '100%' }} /> : <Text style={{ color: ink[400], fontSize: 12 }}>No photo</Text>}
            </View>
            <View style={{ flex: 1, gap: 8 }}>
              <Button title="Take photo" icon="camera-outline" size="sm" variant="outline" onPress={() => pick(true)} />
              <Button title="Choose from gallery" icon="images-outline" size="sm" variant="outline" onPress={() => pick(false)} />
              {!!currentImage && <Button title="Remove photo" icon="trash-outline" size="sm" variant="danger-outline" onPress={() => (setImage(null), setRemoveImage(true))} />}
            </View>
          </Row>
          <Muted style={{ marginTop: 8 }}>JPG, PNG or WebP, up to 2 MB.</Muted>
        </Card>

        <Card accent="sky" title="Details">
          <Field label="Name *" error={errors.name}>
            <Input value={form.name} onChangeText={set('name')} placeholder="e.g. Cotton Kurta" />
          </Field>
          <Field label="Category *" error={errors.category}>
            <Input value={form.category} onChangeText={set('category')} placeholder="e.g. Kurtas" />
          </Field>
          {categories?.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} style={{ marginTop: -6, marginBottom: 14 }}>
              {categories.map((c) => (
                <Chip key={c} label={c} active={form.category === c} onPress={() => set('category')(c)} tone="violet" />
              ))}
            </ScrollView>
          )}
          <Field label="Size *">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {SIZES.map((s) => (
                <Chip key={s} label={s} active={form.size === s} onPress={() => set('size')(s)} tone="sky" />
              ))}
            </View>
          </Field>
          <Row gap={10}>
            <Field label="Brand" style={{ flex: 1 }}>
              <Input value={form.brand} onChangeText={set('brand')} />
            </Field>
            <Field label="Colour" style={{ flex: 1 }}>
              <Input value={form.color} onChangeText={set('color')} />
            </Field>
          </Row>
          <Field label="Description" style={{ marginBottom: 0 }}>
            <Input value={form.description} onChangeText={set('description')} multiline placeholder="Fabric, fit, care…" />
          </Field>
        </Card>

        <Card accent="emerald" title="Price & stock">
          <Row gap={10}>
            <Field label="Purchase price (₹) *" error={errors.purchasePrice} style={{ flex: 1 }}>
              <Input value={form.purchasePrice} onChangeText={(v) => set('purchasePrice')(num(v))} keyboardType="decimal-pad" />
            </Field>
            <Field label="Selling price (₹) *" error={errors.sellingPrice} style={{ flex: 1 }}>
              <Input value={form.sellingPrice} onChangeText={(v) => set('sellingPrice')(num(v))} keyboardType="decimal-pad" />
            </Field>
          </Row>
          <Row gap={10}>
            <Field label="Discount (%)" error={errors.discount} style={{ flex: 1 }}>
              <Input value={form.discount} onChangeText={(v) => set('discount')(num(v))} keyboardType="decimal-pad" placeholder="0" />
            </Field>
            <Field label="Low-stock alert at" style={{ flex: 1 }}>
              <Input value={form.lowStockThreshold} onChangeText={(v) => set('lowStockThreshold')(v.replace(/\D/g, ''))} keyboardType="number-pad" />
            </Field>
          </Row>
          {editing ? (
            <Muted>Stock: {product?.quantity} units. Use Restock or Adjust stock on the product page to change it.</Muted>
          ) : (
            <Field label="Opening stock" hint="Units you have now. The product code is created automatically." style={{ marginBottom: 0 }}>
              <Input value={form.quantity} onChangeText={(v) => set('quantity')(v.replace(/\D/g, ''))} keyboardType="number-pad" placeholder="0" />
            </Field>
          )}
        </Card>

        <Button title={editing ? 'Save changes' : 'Create product'} icon="checkmark" size="lg" onPress={save} loading={busy} />
        <Pressable onPress={() => router.back()} style={{ padding: 14, alignItems: 'center' }}>
          <Text style={{ color: colors.muted }}>Cancel</Text>
        </Pressable>
      </Screen>
    </KeyboardView>
  );
}
