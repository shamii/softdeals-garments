import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api, fileUrl } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { useDebounce } from '../../../lib/hooks';
import { calculateBill } from '../../../lib/billing';
import { onScan } from '../../../lib/scanBus';
import { money, PAYMENT_LABELS, PAYMENT_METHODS } from '../../../lib/format';
import { toast } from '../../../components/Toast';
import { Badge, Button, Card, EmptyState, Field, IconButton, Input, KeyboardView, KeyValue, Loading, Muted, ProductThumb, Row, Screen, SearchBar, Segmented, Sheet, Toggle } from '../../../components/ui';
import { colors, ink, tones } from '../../../lib/theme';

const EMPTY_CUSTOMER = { mobile: '', name: '', record: null, looking: false };

/** Item / bill discount: number plus a %/₹ switch. */
function DiscountInput({ type, value, onChange }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Input value={String(value ?? '')} onChangeText={(v) => onChange({ type, value: v.replace(/[^0-9.]/g, '') })} keyboardType="decimal-pad" placeholder="0" style={{ width: 80, minHeight: 38 }} />
      <Pressable onPress={() => onChange({ type: type === 'percent' ? 'flat' : 'percent', value })} style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, backgroundColor: ink[100] }}>
        <Text style={{ fontWeight: '700', color: ink[700] }}>{type === 'percent' ? '%' : '₹'}</Text>
      </Pressable>
    </View>
  );
}

export default function POS() {
  const router = useRouter();
  const { settings } = useAuth();
  const [tab, setTab] = useState('products');
  const [query, setQuery] = useState('');
  const q = useDebounce(query, 300);
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(true);

  const [cart, setCart] = useState([]); // { product, quantity, discountType, discountValue }
  const [customer, setCustomer] = useState(EMPTY_CUSTOMER);
  const [overall, setOverall] = useState({ type: 'flat', value: '' });
  const [gstEnabled, setGstEnabled] = useState(settings?.gstEnabled ?? true);
  const [gstRate, setGstRate] = useState(String(settings?.gstRate ?? 5));
  const [payment, setPayment] = useState('CASH');
  const [received, setReceived] = useState('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const settingsApplied = useRef(false);

  useEffect(() => {
    if (settings && !settingsApplied.current) {
      settingsApplied.current = true;
      setGstEnabled(settings.gstEnabled);
      setGstRate(String(settings.gstRate));
    }
  }, [settings]);

  // Product search (in-stock products when empty, like the web POS).
  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on query change
    setSearching(true);
    const req = q.trim() ? api.get('/products/lookup', { q }) : api.get('/products', { limit: 40, sort: 'name', stock: 'in' });
    req
      .then((res) => !cancelled && setResults(res.data))
      .catch((err) => !cancelled && toast.error(err.message))
      .finally(() => !cancelled && setSearching(false));
    return () => {
      cancelled = true;
    };
  }, [q]);

  const cartRef = useRef(cart);
  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  const addToCart = useCallback((p) => {
    if (p.quantity <= 0) return toast.error(`${p.name} is out of stock`);
    const existing = cartRef.current.find((l) => l.product._id === p._id);
    if (existing && existing.quantity >= p.quantity) return toast.error(`Only ${p.quantity} of ${p.code} in stock`);
    setCart((c) =>
      c.some((l) => l.product._id === p._id)
        ? c.map((l) => (l.product._id === p._id ? { ...l, quantity: Math.min(l.quantity + 1, p.quantity) } : l))
        : [...c, { product: p, quantity: 1, discountType: 'percent', discountValue: p.discount ? String(p.discount) : '' }]
    );
    toast.success(`${p.code} added`, { duration: 1200 });
  }, []);

  const setQty = (id, qty) =>
    setCart((c) =>
      c.map((l) => {
        if (l.product._id !== id) return l;
        if (qty > l.product.quantity) {
          toast.error(`Only ${l.product.quantity} of ${l.product.code} in stock`);
          return l;
        }
        return { ...l, quantity: Math.max(1, qty) };
      })
    );
  const removeLine = (id) => setCart((c) => c.filter((l) => l.product._id !== id));

  // Exact code lookup (search "Enter" and camera scans).
  const lookupCode = useCallback(
    async (term) => {
      term = String(term || '').trim();
      if (!term) return;
      try {
        const res = await api.get('/products/lookup', { q: term });
        const list = res.data;
        const exact = list.find((p) => p.code.toUpperCase() === term.toUpperCase());
        if (exact || list.length === 1) {
          addToCart(exact || list[0]);
          setQuery('');
        } else if (!list.length) toast.error(`No product found for "${term}"`);
        else {
          setQuery(term);
          setTab('products');
        }
      } catch (err) {
        toast.error(err.message);
      }
    },
    [addToCart]
  );

  const openScanner = () => {
    onScan((code) => lookupCode(code));
    router.push('/scan');
  };

  // Customer lookup by mobile.
  useEffect(() => {
    const m = customer.mobile;
    if (!/^\d{10,15}$/.test(m)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clear the looked-up customer when the number changes
      if (customer.record) setCustomer((c) => ({ ...c, record: null }));
      return;
    }
    let cancelled = false;
    setCustomer((c) => ({ ...c, looking: true }));
    api
      .get(`/customers/mobile/${m}`)
      .then((res) => !cancelled && setCustomer((c) => ({ ...c, record: res.data, name: res.data?.name || c.name, looking: false })))
      .catch(() => !cancelled && setCustomer((c) => ({ ...c, looking: false })));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer.mobile]);

  const bill = useMemo(
    () =>
      calculateBill({
        lines: cart.map((l) => ({ rate: l.product.sellingPrice, quantity: l.quantity, discountType: l.discountType, discountValue: l.discountValue })),
        overallDiscountType: overall.type,
        overallDiscountValue: overall.value,
        gstEnabled,
        gstRate,
      }),
    [cart, overall, gstEnabled, gstRate]
  );
  const change = payment === 'CASH' && received !== '' ? Number(received) - bill.grandTotal : null;

  const reset = () => {
    setCart([]);
    setCustomer(EMPTY_CUSTOMER);
    setOverall({ type: 'flat', value: '' });
    setPayment('CASH');
    setReceived('');
    setReference('');
    setNotes('');
    setTab('products');
  };

  const checkout = async () => {
    if (!cart.length || busy) return;
    if (customer.mobile && !/^\d{10,15}$/.test(customer.mobile)) return toast.error('Enter a valid 10-digit mobile number or leave it empty');
    if (payment === 'CASH' && received !== '' && Number(received) < bill.grandTotal) return toast.error('Cash received is less than the payable amount');
    setBusy(true);
    try {
      const res = await api.post('/sales', {
        items: cart.map((l) => ({ productId: l.product._id, quantity: l.quantity, discountType: l.discountType, discountValue: Number(l.discountValue) || 0 })),
        ...(customer.record ? { customerId: customer.record._id } : customer.mobile ? { customer: { mobile: customer.mobile, name: customer.name.trim() || undefined } } : {}),
        overallDiscountType: overall.type,
        overallDiscountValue: Number(overall.value) || 0,
        gstEnabled,
        gstRate: Number(gstRate) || 0,
        paymentMethod: payment,
        paymentReference: reference.trim() || undefined,
        amountReceived: payment === 'CASH' && received !== '' ? Number(received) : undefined,
        notes: notes.trim() || undefined,
      });
      setDone(res.data);
      toast.success(res.message);
      reset();
    } catch (err) {
      toast.error(err.message || 'Could not complete the sale');
    } finally {
      setBusy(false);
    }
  };

  const cartCount = cart.reduce((s, l) => s + l.quantity, 0);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ padding: 12, paddingBottom: 4, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'products', label: 'Products' },
            { value: 'cart', label: `Cart${cartCount ? ` (${cartCount})` : ''}` },
          ]}
        />
        <View style={{ height: 8 }} />
      </View>

      {tab === 'products' ? (
        <View style={{ flex: 1 }}>
          <View style={{ padding: 12, paddingBottom: 6 }}>
            <SearchBar
              value={query}
              onChangeText={setQuery}
              placeholder="Product code, name or brand"
              onSubmitEditing={() => lookupCode(query)}
              right={<IconButton icon="barcode-outline" color={colors.brand} size={22} onPress={openScanner} label="Scan barcode" />}
            />
          </View>
          {searching && !results.length ? (
            <Loading />
          ) : (
            <FlatList
              data={results}
              keyExtractor={(p) => p._id}
              contentContainerStyle={{ padding: 12, paddingTop: 4, paddingBottom: 100 }}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={<EmptyState icon="search-outline" title={q ? `No products match "${q}"` : 'No products in stock'} text={q ? undefined : 'Add products first.'} />}
              renderItem={({ item: p }) => {
                const inCart = cart.find((l) => l.product._id === p._id);
                return (
                  <Pressable onPress={() => addToCart(p)} style={({ pressed }) => [{ flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: inCart ? tones.violet.border : colors.border, padding: 10, marginBottom: 8 }, pressed && { opacity: 0.7 }]}>
                    <ProductThumb uri={fileUrl(p.image)} size={52} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontWeight: '600', color: colors.text }} numberOfLines={1}>
                        {p.name}
                      </Text>
                      <Muted numberOfLines={1}>
                        {p.code} · {p.size}
                        {p.color ? ` · ${p.color}` : ''}
                      </Muted>
                      <Text style={{ fontSize: 12, color: p.quantity <= 0 ? colors.danger : p.quantity <= p.lowStockThreshold ? '#b45309' : ink[400], marginTop: 2 }}>
                        {p.quantity <= 0 ? 'Out of stock' : `${p.quantity} in stock`}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 4 }}>
                      <Text style={{ fontWeight: '700', color: colors.text }}>{money(p.sellingPrice)}</Text>
                      {inCart ? <Badge color="blue">× {inCart.quantity}</Badge> : p.discount ? <Badge color="green">{p.discount}% off</Badge> : null}
                    </View>
                  </Pressable>
                );
              }}
            />
          )}
          {cart.length > 0 && (
            <View style={{ position: 'absolute', left: 12, right: 12, bottom: 12 }}>
              <Button title={`View cart · ${cartCount} item${cartCount === 1 ? '' : 's'} · ${money(bill.grandTotal)}`} variant="brand" size="lg" icon="cart" onPress={() => setTab('cart')} />
            </View>
          )}
        </View>
      ) : (
        <KeyboardView>
          <Screen>
            {!cart.length ? (
              <EmptyState icon="cart-outline" title="Cart is empty" text="Tap products or scan a barcode to add them." action={<Button title="Scan barcode" icon="barcode-outline" variant="outline" onPress={openScanner} />} />
            ) : (
              <>
                <Card accent="violet" title={`Items (${cartCount})`} action={<Text style={{ color: colors.danger, fontWeight: '600', fontSize: 13 }} onPress={() => setCart([])}>Clear</Text>}>
                  {cart.map((l, i) => {
                    const line = bill.items[i];
                    return (
                      <View key={l.product._id} style={{ paddingVertical: 10, borderBottomWidth: i === cart.length - 1 ? 0 : 1, borderBottomColor: colors.border }}>
                        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontWeight: '600', color: colors.text }} numberOfLines={1}>
                              {l.product.name}
                            </Text>
                            <Muted>
                              {l.product.code} · {l.product.size} · {money(l.product.sellingPrice)}
                            </Muted>
                          </View>
                          <IconButton icon="trash-outline" color={colors.danger} size={18} onPress={() => removeLine(l.product._id)} label="Remove" />
                        </Row>
                        <Row style={{ justifyContent: 'space-between', marginTop: 8 }}>
                          <Row gap={4} style={{ borderWidth: 1, borderColor: ink[200], borderRadius: 10 }}>
                            <IconButton icon="remove" onPress={() => setQty(l.product._id, l.quantity - 1)} disabled={l.quantity <= 1} label="Decrease" />
                            <Text style={{ minWidth: 26, textAlign: 'center', fontWeight: '700', color: colors.text }}>{l.quantity}</Text>
                            <IconButton icon="add" onPress={() => setQty(l.product._id, l.quantity + 1)} disabled={l.quantity >= l.product.quantity} label="Increase" />
                          </Row>
                          <DiscountInput type={l.discountType} value={l.discountValue} onChange={({ type, value }) => setCart((c) => c.map((x) => (x === l ? { ...x, discountType: type, discountValue: value } : x)))} />
                        </Row>
                        <Row style={{ justifyContent: 'flex-end', marginTop: 6 }}>
                          {line?.discountAmount > 0 && <Muted style={{ textDecorationLine: 'line-through', marginRight: 8 }}>{money(line.gross)}</Muted>}
                          <Text style={{ fontWeight: '700', color: colors.text }}>{money(line?.total)}</Text>
                        </Row>
                      </View>
                    );
                  })}
                  <Button title="Add more" icon="add" variant="outline" size="sm" onPress={() => setTab('products')} style={{ marginTop: 8, alignSelf: 'flex-start' }} />
                </Card>

                <Card accent="sky" title="Customer (optional)">
                  <Field label="Mobile number" hint={customer.looking ? 'Looking up…' : customer.record ? `Existing customer · ${customer.record.loyaltyPoints} points` : customer.mobile.length >= 10 ? 'New customer — will be added with this bill' : 'Links the bill and awards loyalty points'}>
                    <Input icon="call-outline" value={customer.mobile} onChangeText={(v) => setCustomer({ ...customer, mobile: v.replace(/\D/g, '').slice(0, 15) })} keyboardType="phone-pad" placeholder="10-digit mobile" />
                  </Field>
                  {customer.mobile.length >= 10 && (
                    <Field label="Name" style={{ marginBottom: 0 }}>
                      <Input value={customer.name} onChangeText={(name) => setCustomer({ ...customer, name })} placeholder="Customer name" editable={!customer.record} />
                    </Field>
                  )}
                </Card>

                <Card accent="amber" title="Discount & GST">
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Text style={{ fontWeight: '600', color: colors.text }}>Bill discount</Text>
                    <DiscountInput type={overall.type} value={overall.value} onChange={setOverall} />
                  </Row>
                  <View style={{ height: 8 }} />
                  <Row style={{ justifyContent: 'space-between' }}>
                    <View style={{ flex: 1 }}>
                      <Toggle value={gstEnabled} onChange={setGstEnabled} label="Apply GST" />
                    </View>
                    {gstEnabled && (
                      <Row gap={4}>
                        <Input value={gstRate} onChangeText={(v) => setGstRate(v.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" style={{ width: 64, minHeight: 38 }} />
                        <Text style={{ color: ink[500] }}>%</Text>
                      </Row>
                    )}
                  </Row>
                </Card>

                <Card accent="emerald" title="Payment">
                  <Segmented value={payment} onChange={setPayment} options={PAYMENT_METHODS.map((m) => ({ value: m, label: PAYMENT_LABELS[m] }))} style={{ marginBottom: 12 }} />
                  {payment === 'CASH' ? (
                    <Field label="Cash received" hint={change !== null ? (change >= 0 ? `Change to return: ${money(change)}` : `Short by ${money(-change)}`) : 'Optional'}>
                      <Input icon="cash-outline" value={received} onChangeText={(v) => setReceived(v.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" placeholder={String(bill.grandTotal)} />
                    </Field>
                  ) : (
                    <Field label="Reference (optional)" hint="UPI transaction ID, card last 4 digits…">
                      <Input value={reference} onChangeText={setReference} autoCapitalize="characters" />
                    </Field>
                  )}
                  <Field label="Notes (optional)" style={{ marginBottom: 0 }}>
                    <Input value={notes} onChangeText={setNotes} placeholder="Shown on the invoice" />
                  </Field>
                </Card>

                <Card accent="indigo" title="Summary">
                  <KeyValue label="Subtotal" value={money(bill.subtotal)} />
                  {bill.itemDiscountTotal > 0 && <KeyValue label="Item discounts" value={`− ${money(bill.itemDiscountTotal)}`} color={colors.success} />}
                  {bill.overallDiscountAmount > 0 && <KeyValue label="Bill discount" value={`− ${money(bill.overallDiscountAmount)}`} color={colors.success} />}
                  <KeyValue label="Taxable amount" value={money(bill.taxableAmount)} />
                  {gstEnabled && <KeyValue label={`GST (${bill.gstRate}%)`} value={money(bill.gstAmount)} />}
                  {bill.roundOff !== 0 && <KeyValue label="Round off" value={money(bill.roundOff)} />}
                  <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 8 }} />
                  <KeyValue label="Payable" value={money(bill.grandTotal)} bold />
                </Card>

                <Button title={`Complete sale · ${money(bill.grandTotal)}`} icon="checkmark-circle" variant="success" size="lg" onPress={checkout} loading={busy} />
              </>
            )}
          </Screen>
        </KeyboardView>
      )}

      <Sheet
        visible={!!done}
        onClose={() => setDone(null)}
        title="Sale completed"
        footer={
          <Row>
            <Button title="New bill" variant="outline" style={{ flex: 1 }} onPress={() => setDone(null)} />
            <Button
              title="View invoice"
              icon="receipt-outline"
              style={{ flex: 1 }}
              onPress={() => {
                const id = done._id;
                setDone(null);
                router.push(`/invoice/${id}`);
              }}
            />
          </Row>
        }
      >
        {done && (
          <View style={{ alignItems: 'center', paddingVertical: 10 }}>
            <View style={{ width: 60, height: 60, borderRadius: 99, backgroundColor: tones.emerald.bg, alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
              <Text style={{ fontSize: 28 }}>✓</Text>
            </View>
            <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{done.invoiceNo}</Text>
            <Text style={{ fontSize: 28, fontWeight: '800', color: colors.text, marginTop: 4 }}>{money(done.grandTotal)}</Text>
            <Muted style={{ marginTop: 4 }}>
              {PAYMENT_LABELS[done.paymentMethod]}
              {done.changeReturned > 0 ? ` · Change ${money(done.changeReturned)}` : ''}
              {done.loyaltyPointsEarned > 0 ? ` · +${done.loyaltyPointsEarned} points` : ''}
            </Muted>
          </View>
        )}
      </Sheet>
    </View>
  );
}
