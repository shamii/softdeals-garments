import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api, fileUrl } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { useApi, useDebounce, usePagedApi } from '../../../lib/hooks';
import { money, number, SIZES } from '../../../lib/format';
import { toast } from '../../../components/Toast';
import { Badge, Button, Chip, ConfirmSheet, EmptyState, ErrorState, Field, IconButton, Input, Loading, Muted, ProductThumb, Row, SearchBar, Segmented, Sheet, StockBadge } from '../../../components/ui';
import { colors, ink } from '../../../lib/theme';

const SORTS = [
  { value: 'newest', label: 'Newest' },
  { value: 'name', label: 'Name A–Z' },
  { value: 'code', label: 'Code' },
  { value: 'price_asc', label: 'Price ↑' },
  { value: 'price_desc', label: 'Price ↓' },
  { value: 'stock_asc', label: 'Stock ↑' },
  { value: 'stock_desc', label: 'Stock ↓' },
];

export default function Products() {
  const router = useRouter();
  const { isAdmin } = useAuth();
  const [search, setSearch] = useState('');
  const q = useDebounce(search);
  const [filters, setFilters] = useState({ category: '', size: '', stock: '', sort: 'newest' });
  const [filterOpen, setFilterOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const { data: categories } = useApi('/products/categories');
  const { items, meta, loading, loadingMore, refreshing, error, loadMore, refresh, reload } = usePagedApi('/products', { search: q, ...filters });

  const activeFilters = [filters.category, filters.size, filters.stock].filter(Boolean).length;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ padding: 12, gap: 8, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Search name, code or brand"
          right={
            <View>
              <IconButton icon="options-outline" color={activeFilters ? colors.brand : ink[500]} onPress={() => setFilterOpen(true)} label="Filters" />
              {activeFilters > 0 && <View style={{ position: 'absolute', top: 4, right: 4, width: 8, height: 8, borderRadius: 99, backgroundColor: colors.brand }} />}
            </View>
          }
        />
        <Row style={{ justifyContent: 'space-between' }}>
          <Muted>{meta ? `${number(meta.total)} products` : ' '}</Muted>
          {isAdmin && (
            <Row>
              <Button title="Bulk price" icon="trending-up" size="sm" variant="outline" onPress={() => setBulkOpen(true)} />
              <Button title="Add" icon="add" size="sm" variant="brand" onPress={() => router.push('/product-form')} />
            </Row>
          )}
        </Row>
      </View>

      {error && !items.length ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading && !items.length ? (
        <Loading />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(p) => p._id}
          contentContainerStyle={{ padding: 12, paddingBottom: 40 }}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
          ListFooterComponent={loadingMore ? <ActivityIndicator style={{ margin: 16 }} color={colors.brand} /> : null}
          ListEmptyComponent={<EmptyState icon="shirt-outline" title={q || activeFilters ? 'No products match' : 'No products yet'} text={isAdmin && !q ? 'Tap Add to create your first product.' : undefined} />}
          renderItem={({ item: p }) => (
            <Pressable onPress={() => router.push(`/product/${p._id}`)} style={({ pressed }) => [{ flexDirection: 'row', gap: 12, backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 10, marginBottom: 8 }, pressed && { opacity: 0.7 }]}>
              <ProductThumb uri={fileUrl(p.image)} size={60} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontWeight: '600', color: colors.text }} numberOfLines={1}>
                  {p.name}
                </Text>
                <Muted numberOfLines={1}>
                  {p.code} · {p.category} · {p.size}
                  {p.color ? ` · ${p.color}` : ''}
                </Muted>
                <Row style={{ justifyContent: 'space-between', marginTop: 4 }}>
                  <Row gap={6}>
                    <Text style={{ fontWeight: '700', color: colors.text }}>{money(p.sellingPrice)}</Text>
                    {p.discount > 0 && <Badge color="green">{p.discount}% off</Badge>}
                  </Row>
                  <StockBadge quantity={p.quantity} threshold={p.lowStockThreshold} />
                </Row>
              </View>
            </Pressable>
          )}
        />
      )}

      <Sheet visible={filterOpen} onClose={() => setFilterOpen(false)} title="Filter & sort" footer={<Row><Button title="Reset" variant="outline" style={{ flex: 1 }} onPress={() => setFilters({ category: '', size: '', stock: '', sort: 'newest' })} /><Button title="Done" style={{ flex: 1 }} onPress={() => setFilterOpen(false)} /></Row>}>
        <Field label="Stock">
          <Segmented value={filters.stock} onChange={(stock) => setFilters({ ...filters, stock })} options={[{ value: '', label: 'All' }, { value: 'in', label: 'In stock' }, { value: 'low', label: 'Low' }, { value: 'out', label: 'Out' }]} />
        </Field>
        <Field label="Category">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            <Chip label="All" active={!filters.category} onPress={() => setFilters({ ...filters, category: '' })} tone="violet" />
            {(categories || []).map((c) => (
              <Chip key={c} label={c} active={filters.category === c} onPress={() => setFilters({ ...filters, category: c })} tone="violet" />
            ))}
          </ScrollView>
        </Field>
        <Field label="Size">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Chip label="All" active={!filters.size} onPress={() => setFilters({ ...filters, size: '' })} tone="sky" />
            {SIZES.map((s) => (
              <Chip key={s} label={s} active={filters.size === s} onPress={() => setFilters({ ...filters, size: s })} tone="sky" />
            ))}
          </View>
        </Field>
        <Field label="Sort by">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {SORTS.map((s) => (
              <Chip key={s.value} label={s.label} active={filters.sort === s.value} onPress={() => setFilters({ ...filters, sort: s.value })} tone="amber" />
            ))}
          </View>
        </Field>
      </Sheet>

      {isAdmin && <BulkPriceSheet visible={bulkOpen} onClose={() => setBulkOpen(false)} onDone={reload} />}
    </View>
  );
}

/** Admin: change every product's selling price by a percentage (same as the web Products page). */
function BulkPriceSheet({ visible, onClose, onDone }) {
  const [percent, setPercent] = useState('');
  const [confirm, setConfirm] = useState(false);
  const n = Number(percent);
  const valid = percent !== '' && !Number.isNaN(n) && n !== 0 && n >= -90 && n <= 500;

  const apply = async () => {
    try {
      const res = await api.post('/products/bulk-price', { percent: n });
      toast.success(res.message);
      setPercent('');
      setConfirm(false);
      onClose();
      onDone();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <>
      <Sheet visible={visible && !confirm} onClose={onClose} title="Change all selling prices" footer={<Button title="Apply to all products" icon="trending-up" disabled={!valid} onPress={() => setConfirm(true)} />}>
        <Muted style={{ marginBottom: 12 }}>Increase or decrease the selling price of every product by a percentage. Use a minus sign to decrease, e.g. -10. Existing invoices are not affected.</Muted>
        <Field label="Percentage" hint="Between -90 and 500">
          <Input value={percent} onChangeText={(v) => setPercent(v.replace(/[^0-9.-]/g, ''))} keyboardType="numbers-and-punctuation" placeholder="e.g. 5 or -10" right={<Text style={{ color: ink[500], fontWeight: '700' }}>%</Text>} />
        </Field>
        <Row>
          {[5, 10, -5, -10].map((v) => (
            <Chip key={v} label={`${v > 0 ? '+' : ''}${v}%`} active={n === v} onPress={() => setPercent(String(v))} tone={v > 0 ? 'emerald' : 'red'} />
          ))}
        </Row>
      </Sheet>
      <ConfirmSheet
        visible={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={apply}
        danger={n < 0}
        title="Update all prices?"
        confirmLabel={`${n > 0 ? 'Increase' : 'Decrease'} by ${Math.abs(n)}%`}
        message={`Every product's selling price will ${n > 0 ? 'increase' : 'decrease'} by ${Math.abs(n)}%. The change is recorded in each product's price history.`}
      />
    </>
  );
}
