import { useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { fileUrl } from '../../lib/api';
import { useApi, useDebounce, usePagedApi } from '../../lib/hooks';
import { dateTime, money0, MOVEMENT_LABELS, number } from '../../lib/format';
import { Chip, EmptyState, ErrorState, ListRow, Loading, Muted, ProductThumb, SearchBar, Segmented, StatCard, StockBadge } from '../../components/ui';
import { colors, tones } from '../../lib/theme';

const TABS = [
  { value: 'low', label: 'Low stock' },
  { value: 'movements', label: 'Stock history' },
];

const MOVE_TONE = { INITIAL: 'sky', RESTOCK: 'emerald', SALE: 'violet', SALE_CANCEL: 'amber', ADJUSTMENT_IN: 'teal', ADJUSTMENT_OUT: 'red' };

function Summary() {
  const router = useRouter();
  const { data: s } = useApi('/inventory/summary');
  if (!s) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 12, paddingBottom: 0 }}>
      <StatCard style={{ width: '48%' }} icon="shirt-outline" tone="violet" label="Products" value={number(s.products)} footnote={`${number(s.units)} units`} />
      <StatCard style={{ width: '48%' }} icon="wallet-outline" tone="emerald" label="Retail value" value={money0(s.retailValue)} footnote={`Cost ${money0(s.costValue)}`} />
      <StatCard style={{ width: '48%' }} icon="warning-outline" tone="amber" label="Low stock" value={number(s.lowStock)} onPress={() => router.push('/products')} />
      <StatCard style={{ width: '48%' }} icon="close-circle-outline" tone="red" label="Out of stock" value={number(s.outOfStock)} />
    </View>
  );
}

function LowStock() {
  const router = useRouter();
  const { data, loading, refreshing, error, reload, refresh } = useApi('/inventory/low-stock');
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !data) return <Loading />;
  return (
    <FlatList
      data={data || []}
      keyExtractor={(p) => p._id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      ListHeaderComponent={<Summary />}
      ListEmptyComponent={<EmptyState icon="checkmark-circle-outline" title="All stocked up" text="No product is at or below its low-stock level." />}
      contentContainerStyle={{ paddingBottom: 30 }}
      renderItem={({ item: p }) => (
        <ListRow
          onPress={() => router.push(`/product/${p._id}`)}
          left={<ProductThumb uri={fileUrl(p.image)} size={44} />}
          title={p.name}
          subtitle={`${p.code} · ${p.size}${p.color ? ` · ${p.color}` : ''} · alert at ${p.lowStockThreshold}`}
          right={<StockBadge quantity={p.quantity} threshold={p.lowStockThreshold} />}
        />
      )}
    />
  );
}

function Movements() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const q = useDebounce(search);
  const [type, setType] = useState('');
  const { items, loading, loadingMore, refreshing, error, loadMore, refresh, reload } = usePagedApi('/inventory/movements', { search: q, type });

  return (
    <View style={{ flex: 1 }}>
      <View style={{ padding: 12, gap: 8, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <SearchBar value={search} onChangeText={setSearch} placeholder="Product, code or invoice no" />
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={[['', 'All'], ...Object.entries(MOVEMENT_LABELS)]}
          keyExtractor={([v]) => v || 'all'}
          contentContainerStyle={{ gap: 6 }}
          renderItem={({ item: [v, l] }) => <Chip label={l} active={type === v} onPress={() => setType(v)} tone="teal" />}
        />
      </View>
      {error && !items.length ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading && !items.length ? (
        <Loading />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(m) => m._id}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
          ListFooterComponent={loadingMore ? <ActivityIndicator style={{ margin: 16 }} color={colors.brand} /> : <View style={{ height: 24 }} />}
          ListEmptyComponent={<EmptyState icon="swap-vertical-outline" title="No stock movements" />}
          renderItem={({ item: m }) => {
            const t = tones[MOVE_TONE[m.type] || 'sky'];
            return (
              <ListRow
                onPress={() => (m.sale ? router.push(`/invoice/${m.sale}`) : router.push(`/product/${m.product}`))}
                title={m.productName}
                subtitle={`${m.productCode} · ${MOVEMENT_LABELS[m.type] || m.type}${m.reference ? ` · ${m.reference}` : ''}\n${dateTime(m.createdAt)}${m.performedBy?.name ? ` · ${m.performedBy.name}` : ''}${m.note ? `\n${m.note}` : ''}`}
                right={
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ fontWeight: '800', fontSize: 16, color: m.quantity > 0 ? colors.success : colors.danger }}>
                      {m.quantity > 0 ? '+' : ''}
                      {m.quantity}
                    </Text>
                    <Muted>
                      {m.before} → {m.after}
                    </Muted>
                    <View style={{ width: 8, height: 8, borderRadius: 99, backgroundColor: t.solid, marginTop: 4 }} />
                  </View>
                }
              />
            );
          }}
        />
      )}
    </View>
  );
}

export default function Inventory() {
  const params = useLocalSearchParams();
  const [tab, setTab] = useState(params.tab === 'movements' ? 'movements' : 'low');
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ padding: 12, paddingBottom: 0, backgroundColor: '#fff' }}>
        <Segmented value={tab} onChange={setTab} options={TABS} />
      </View>
      {tab === 'low' ? <LowStock /> : <Movements />}
    </View>
  );
}
