import { useState } from 'react';
import { Image, RefreshControl, Text, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { api, fileUrl } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { useApi } from '../../../lib/hooks';
import { dateTime, money, MOVEMENT_LABELS, number } from '../../../lib/format';
import { toast } from '../../../components/Toast';
import { Badge, Button, Card, ConfirmSheet, EmptyState, ErrorState, Field, Input, KeyValue, ListRow, Loading, Muted, ProductThumb, Row, Screen, Segmented, Sheet, StockBadge } from '../../../components/ui';
import { colors, ink } from '../../../lib/theme';

const num = (v) => v.replace(/[^0-9.]/g, '');

export default function ProductDetail() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { isAdmin } = useAuth();
  const { data: p, raw, loading, error, reload, refreshing, refresh } = useApi(`/products/${id}`);
  const [sheet, setSheet] = useState(null); // 'price' | 'restock' | 'adjust' | 'delete'

  if (error && !p) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !p) return <Loading />;
  if (!p) return null;
  const movements = raw?.movements || [];
  const margin = p.sellingPrice ? ((p.sellingPrice - p.purchasePrice) / p.sellingPrice) * 100 : 0;
  const close = () => setSheet(null);
  const done = (msg) => {
    toast.success(msg);
    close();
    reload();
  };

  return (
    <>
      <Stack.Screen options={{ title: p.code }} />
      <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
        <View style={{ backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', marginBottom: 14 }}>
          {p.image ? <Image source={{ uri: fileUrl(p.image) }} style={{ width: '100%', aspectRatio: 4 / 3, backgroundColor: ink[100] }} resizeMode="cover" /> : <View style={{ alignItems: 'center', paddingTop: 20 }}><ProductThumb size={110} /></View>}
          <View style={{ padding: 16, gap: 4 }}>
            <Text style={{ fontSize: 20, fontWeight: '700', color: colors.text }}>{p.name}</Text>
            <Muted>
              {p.code} · {p.category}
              {p.brand ? ` · ${p.brand}` : ''}
            </Muted>
            <Row style={{ marginTop: 6, flexWrap: 'wrap' }}>
              <Badge color="blue">Size {p.size}</Badge>
              {!!p.color && <Badge>{p.color}</Badge>}
              <StockBadge quantity={p.quantity} threshold={p.lowStockThreshold} />
              {p.discount > 0 && <Badge color="green">{p.discount}% off</Badge>}
            </Row>
            {!!p.description && <Text style={{ color: ink[600], marginTop: 8, lineHeight: 20 }}>{p.description}</Text>}
          </View>
        </View>

        <Card accent="emerald" title="Price & stock" action={isAdmin && <Button title="Edit prices" size="sm" variant="outline" icon="pricetag-outline" onPress={() => setSheet('price')} />}>
          <KeyValue label="Selling price" value={money(p.sellingPrice)} bold />
          {isAdmin && <KeyValue label="Purchase price" value={money(p.purchasePrice)} />}
          {isAdmin && <KeyValue label="Margin" value={`${margin.toFixed(1)}%`} color={margin >= 0 ? colors.success : colors.danger} />}
          <KeyValue label="Default discount" value={`${p.discount || 0}%`} />
          <KeyValue label="In stock" value={`${number(p.quantity)} units`} />
          <KeyValue label="Low-stock alert at" value={number(p.lowStockThreshold)} />
          {isAdmin && <KeyValue label="Stock value (cost)" value={money(p.quantity * p.purchasePrice)} />}
        </Card>

        {isAdmin && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
            <Button title="Restock" icon="add-circle-outline" variant="success" style={{ flexGrow: 1 }} onPress={() => setSheet('restock')} />
            <Button title="Adjust stock" icon="swap-vertical" variant="outline" style={{ flexGrow: 1 }} onPress={() => setSheet('adjust')} />
            <Button title="Edit details" icon="create-outline" variant="outline" style={{ flexGrow: 1 }} onPress={() => router.push(`/product-form?id=${p._id}`)} />
            <Button title="Delete" icon="trash-outline" variant="danger-outline" style={{ flexGrow: 1 }} onPress={() => setSheet('delete')} />
          </View>
        )}

        <Card accent="sky" title="Stock history" bodyStyle={{ padding: 0 }}>
          {movements.length ? (
            movements.map((m) => (
              <ListRow
                key={m._id}
                title={MOVEMENT_LABELS[m.type] || m.type}
                subtitle={`${dateTime(m.createdAt)}${m.reference ? ` · ${m.reference}` : ''}${m.note ? ` · ${m.note}` : ''}`}
                right={
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ fontWeight: '700', color: m.quantity >= 0 ? colors.success : colors.danger }}>
                      {m.quantity >= 0 ? '+' : ''}
                      {m.quantity}
                    </Text>
                    <Muted style={{ fontSize: 11 }}>
                      {m.before} → {m.after}
                    </Muted>
                  </View>
                }
              />
            ))
          ) : (
            <EmptyState title="No stock movements yet" />
          )}
        </Card>

        {isAdmin && p.priceHistory?.length > 0 && (
          <Card accent="violet" title="Price history" bodyStyle={{ padding: 0 }}>
            {[...p.priceHistory].reverse().map((h, i) => (
              <ListRow key={h._id || i} title={`Sell ${money(h.sellingPrice)} · Buy ${money(h.purchasePrice)}`} subtitle={`${dateTime(h.changedAt)}${h.discount ? ` · ${h.discount}% off` : ''}`} />
            ))}
          </Card>
        )}
      </Screen>

      {isAdmin && (
        <>
          <PriceSheet visible={sheet === 'price'} product={p} onClose={close} onDone={done} />
          <RestockSheet visible={sheet === 'restock'} product={p} onClose={close} onDone={done} />
          <AdjustSheet visible={sheet === 'adjust'} product={p} onClose={close} onDone={done} />
          <ConfirmSheet
            visible={sheet === 'delete'}
            onClose={close}
            title="Delete product?"
            confirmLabel="Delete"
            message={`Remove ${p.name} (${p.code})? It disappears from the product list and the POS. Its sales history is kept.`}
            onConfirm={async () => {
              try {
                const res = await api.delete(`/products/${p._id}`);
                toast.success(res.message);
                close();
                router.back();
              } catch (err) {
                toast.error(err.message);
              }
            }}
          />
        </>
      )}
    </>
  );
}

function PriceSheet({ visible, product, onClose, onDone }) {
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const form = f || { purchasePrice: String(product.purchasePrice), sellingPrice: String(product.sellingPrice), discount: String(product.discount || 0) };
  const save = async () => {
    setBusy(true);
    try {
      const res = await api.patch(`/products/${product._id}/price`, { purchasePrice: Number(form.purchasePrice), sellingPrice: Number(form.sellingPrice), discount: Number(form.discount) || 0 });
      setF(null);
      onDone(res.message);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={() => (setF(null), onClose())} title="Update prices" footer={<Button title="Save prices" onPress={save} loading={busy} />}>
      <Field label="Selling price (₹)">
        <Input value={form.sellingPrice} onChangeText={(v) => setF({ ...form, sellingPrice: num(v) })} keyboardType="decimal-pad" />
      </Field>
      <Field label="Purchase price (₹)">
        <Input value={form.purchasePrice} onChangeText={(v) => setF({ ...form, purchasePrice: num(v) })} keyboardType="decimal-pad" />
      </Field>
      <Field label="Default discount (%)" hint="Pre-filled when this product is added to a bill">
        <Input value={form.discount} onChangeText={(v) => setF({ ...form, discount: num(v) })} keyboardType="decimal-pad" />
      </Field>
      <Muted>Existing invoices are not affected. The old prices are kept in the price history.</Muted>
    </Sheet>
  );
}

function RestockSheet({ visible, product, onClose, onDone }) {
  const [form, setForm] = useState({ quantity: '', purchasePrice: '', note: '' });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!(Number(form.quantity) >= 1)) return toast.error('Enter how many units arrived');
    setBusy(true);
    try {
      const res = await api.post(`/inventory/${product._id}/restock`, { quantity: Number(form.quantity), purchasePrice: form.purchasePrice ? Number(form.purchasePrice) : undefined, note: form.note.trim() || undefined });
      setForm({ quantity: '', purchasePrice: '', note: '' });
      onDone(res.message);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={`Restock ${product.code}`} footer={<Button title="Add stock" variant="success" icon="add-circle-outline" onPress={save} loading={busy} />}>
      <Muted style={{ marginBottom: 12 }}>
        Currently {product.quantity} in stock.
        {Number(form.quantity) > 0 ? ` After restock: ${product.quantity + Number(form.quantity)}.` : ''}
      </Muted>
      <Field label="Units received">
        <Input value={form.quantity} onChangeText={(v) => setForm({ ...form, quantity: v.replace(/\D/g, '') })} keyboardType="number-pad" placeholder="e.g. 10" autoFocus />
      </Field>
      <Field label="New purchase price (optional)" hint={`Current: ${money(product.purchasePrice)}`}>
        <Input value={form.purchasePrice} onChangeText={(v) => setForm({ ...form, purchasePrice: num(v) })} keyboardType="decimal-pad" />
      </Field>
      <Field label="Note (optional)">
        <Input value={form.note} onChangeText={(note) => setForm({ ...form, note })} placeholder="Supplier, bill number…" />
      </Field>
    </Sheet>
  );
}

function AdjustSheet({ visible, product, onClose, onDone }) {
  const [form, setForm] = useState({ direction: 'OUT', quantity: '', reason: '' });
  const [busy, setBusy] = useState(false);
  const after = product.quantity + (form.direction === 'IN' ? 1 : -1) * (Number(form.quantity) || 0);
  const save = async () => {
    if (!(Number(form.quantity) >= 1)) return toast.error('Enter the number of units');
    if (form.reason.trim().length < 3) return toast.error('Give a reason (at least 3 characters)');
    if (after < 0) return toast.error(`Only ${product.quantity} in stock`);
    setBusy(true);
    try {
      const res = await api.post(`/inventory/${product._id}/adjust`, { direction: form.direction, quantity: Number(form.quantity), reason: form.reason.trim() });
      setForm({ direction: 'OUT', quantity: '', reason: '' });
      onDone(res.message);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={`Adjust ${product.code}`} footer={<Button title="Save adjustment" onPress={save} loading={busy} />}>
      <Field label="Direction">
        <Segmented value={form.direction} onChange={(direction) => setForm({ ...form, direction })} options={[{ value: 'OUT', label: '− Remove (damage, loss)' }, { value: 'IN', label: '+ Add (found, recount)' }]} />
      </Field>
      <Field label="Units" hint={Number(form.quantity) > 0 ? `Stock: ${product.quantity} → ${after}` : `Currently ${product.quantity} in stock`} error={after < 0 ? 'Stock cannot go below 0' : undefined}>
        <Input value={form.quantity} onChangeText={(v) => setForm({ ...form, quantity: v.replace(/\D/g, '') })} keyboardType="number-pad" />
      </Field>
      <Field label="Reason (required)">
        <Input value={form.reason} onChangeText={(reason) => setForm({ ...form, reason })} placeholder="e.g. Damaged in store" multiline />
      </Field>
    </Sheet>
  );
}
