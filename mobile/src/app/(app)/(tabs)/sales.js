import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { usePagedApi, useDebounce } from '../../../lib/hooks';
import { dateTime, isoDate, money, money0, number, PAYMENT_LABELS, PAYMENT_METHODS } from '../../../lib/format';
import { Badge, Button, Chip, EmptyState, ErrorState, Field, IconButton, ListRow, Loading, Muted, Row, SearchBar, Segmented, Sheet } from '../../../components/ui';
import { colors, ink, tones } from '../../../lib/theme';

const RANGES = [
  { value: 'today', label: 'Today' },
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: 'month', label: 'This month' },
  { value: 'all', label: 'All' },
];

function rangeDates(r) {
  const now = new Date();
  if (r === 'today') return { from: isoDate(now), to: isoDate(now) };
  if (r === '7' || r === '30') return { from: isoDate(new Date(now.getTime() - (Number(r) - 1) * 86400000)), to: isoDate(now) };
  if (r === 'month') return { from: isoDate(new Date(now.getFullYear(), now.getMonth(), 1)), to: isoDate(now) };
  return {};
}

export default function Sales() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const q = useDebounce(search);
  const [range, setRange] = useState('30');
  const [status, setStatus] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const params = useMemo(() => ({ search: q, ...rangeDates(range), status, paymentMethod }), [q, range, status, paymentMethod]);
  const { items, meta, loading, loadingMore, refreshing, error, loadMore, refresh, reload } = usePagedApi('/sales', params);
  const extra = (status ? 1 : 0) + (paymentMethod ? 1 : 0);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ padding: 12, gap: 10, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Invoice no, customer or mobile"
          right={
            <View>
              <IconButton icon="options-outline" color={extra ? colors.brand : ink[500]} onPress={() => setFilterOpen(true)} label="Filters" />
              {extra > 0 && <View style={{ position: 'absolute', top: 4, right: 4, width: 8, height: 8, borderRadius: 99, backgroundColor: colors.brand }} />}
            </View>
          }
        />
        <Segmented scroll value={range} onChange={setRange} options={RANGES} />
        {meta && (
          <Row gap={10}>
            <View style={{ flex: 1, backgroundColor: tones.emerald.bg, borderRadius: 12, padding: 10, borderWidth: 1, borderColor: tones.emerald.border }}>
              <Text style={{ fontSize: 12, color: tones.emerald.fg, fontWeight: '700' }}>Revenue</Text>
              <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>{money0(meta.revenue)}</Text>
            </View>
            <View style={{ flex: 1, backgroundColor: tones.sky.bg, borderRadius: 12, padding: 10, borderWidth: 1, borderColor: tones.sky.border }}>
              <Text style={{ fontSize: 12, color: tones.sky.fg, fontWeight: '700' }}>Completed bills</Text>
              <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>{number(meta.completed)}</Text>
            </View>
          </Row>
        )}
      </View>

      {error && !items.length ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading && !items.length ? (
        <Loading />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(s) => s._id}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
          ListFooterComponent={loadingMore ? <ActivityIndicator style={{ margin: 16 }} color={colors.brand} /> : <View style={{ height: 24 }} />}
          ListEmptyComponent={<EmptyState icon="receipt-outline" title="No invoices found" text="Try a different date range or search." action={<Button title="New bill" icon="cart" variant="brand" onPress={() => router.navigate('/pos')} />} />}
          renderItem={({ item: s }) => {
            const cancelled = s.status === 'CANCELLED';
            return (
              <ListRow
                onPress={() => router.push(`/invoice/${s._id}`)}
                title={s.invoiceNo}
                subtitle={`${s.customerName || 'Walk-in customer'}${s.customerMobile ? ` · ${s.customerMobile}` : ''}\n${dateTime(s.createdAt)} · ${s.totalQuantity} item${s.totalQuantity === 1 ? '' : 's'}`}
                right={
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Text style={{ fontWeight: '700', color: cancelled ? ink[400] : colors.text, textDecorationLine: cancelled ? 'line-through' : 'none' }}>{money(s.grandTotal)}</Text>
                    {cancelled ? <Badge color="red">Cancelled</Badge> : <Badge color="blue">{PAYMENT_LABELS[s.paymentMethod]}</Badge>}
                  </View>
                }
              />
            );
          }}
        />
      )}

      <Sheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="Filter invoices"
        footer={
          <Row>
            <Button title="Reset" variant="outline" style={{ flex: 1 }} onPress={() => (setStatus(''), setPaymentMethod(''))} />
            <Button title="Done" style={{ flex: 1 }} onPress={() => setFilterOpen(false)} />
          </Row>
        }
      >
        <Field label="Status">
          <Segmented value={status} onChange={setStatus} options={[{ value: '', label: 'All' }, { value: 'COMPLETED', label: 'Completed' }, { value: 'CANCELLED', label: 'Cancelled' }]} />
        </Field>
        <Field label="Payment method">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Chip label="All" active={!paymentMethod} onPress={() => setPaymentMethod('')} tone="sky" />
            {PAYMENT_METHODS.map((m) => (
              <Chip key={m} label={PAYMENT_LABELS[m]} active={paymentMethod === m} onPress={() => setPaymentMethod(m)} tone="sky" />
            ))}
          </View>
        </Field>
        <Muted>Date range is chosen with the buttons under the search box.</Muted>
      </Sheet>
    </View>
  );
}
