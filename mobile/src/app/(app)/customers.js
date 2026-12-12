import { useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../../lib/auth';
import { useDebounce, usePagedApi } from '../../lib/hooks';
import { date, money, number } from '../../lib/format';
import CustomerForm from '../../components/CustomerForm';
import { Button, EmptyState, ErrorState, Ionicons, ListRow, Loading, Muted, Row, SearchBar, Segmented } from '../../components/ui';
import { colors, tones } from '../../lib/theme';

const SORTS = [
  { value: 'spent', label: 'Top spend' },
  { value: 'recent', label: 'Recent' },
  { value: 'name', label: 'Name' },
  { value: 'newest', label: 'Newest' },
];

export default function Customers() {
  const router = useRouter();
  const { isAdmin } = useAuth();
  const [search, setSearch] = useState('');
  const q = useDebounce(search);
  const [sort, setSort] = useState('spent');
  const [formOpen, setFormOpen] = useState(false);
  const { items, meta, loading, loadingMore, refreshing, error, loadMore, refresh, reload } = usePagedApi('/customers', { search: q, sort });

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ padding: 12, gap: 8, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <SearchBar value={search} onChangeText={setSearch} placeholder="Name, mobile or email" />
        <Segmented scroll value={sort} onChange={setSort} options={SORTS} />
        <Row style={{ justifyContent: 'space-between' }}>
          <Muted>{meta ? `${number(meta.total)} customers` : ' '}</Muted>
          <Row>
            {isAdmin && <Button title="Offers" icon="logo-whatsapp" size="sm" variant="success" onPress={() => router.push('/offers')} />}
            <Button title="Add" icon="person-add-outline" size="sm" variant="brand" onPress={() => setFormOpen(true)} />
          </Row>
        </Row>
      </View>

      {error && !items.length ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading && !items.length ? (
        <Loading />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(c) => c._id}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
          ListFooterComponent={loadingMore ? <ActivityIndicator style={{ margin: 16 }} color={colors.brand} /> : <View style={{ height: 24 }} />}
          ListEmptyComponent={<EmptyState icon="people-outline" title={q ? 'No customers match' : 'No customers yet'} text="Customers are added automatically when you enter a mobile number on a bill." />}
          renderItem={({ item: c }) => (
            <ListRow
              onPress={() => router.push(`/customer/${c._id}`)}
              left={
                <View style={{ width: 40, height: 40, borderRadius: 99, backgroundColor: tones.sky.bg, borderWidth: 1, borderColor: tones.sky.border, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontWeight: '700', color: tones.sky.fg }}>{c.name.slice(0, 1).toUpperCase()}</Text>
                  {c.whatsappOptIn && (
                    <View style={{ position: 'absolute', right: -2, bottom: -2, backgroundColor: '#fff', borderRadius: 99 }}>
                      <Ionicons name="logo-whatsapp" size={14} color={colors.whatsapp} />
                    </View>
                  )}
                </View>
              }
              title={c.name}
              subtitle={`${c.mobile} · ${number(c.totalPurchases)} bill${c.totalPurchases === 1 ? '' : 's'}${c.lastPurchaseAt ? ` · last ${date(c.lastPurchaseAt)}` : ''}`}
              right={
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ fontWeight: '700', color: colors.text }}>{money(c.totalSpent)}</Text>
                  {c.loyaltyPoints > 0 && <Muted>{number(c.loyaltyPoints)} pts</Muted>}
                </View>
              }
            />
          )}
        />
      )}

      <CustomerForm visible={formOpen} onClose={() => setFormOpen(false)} onSaved={(c) => (reload(), c?._id && router.push(`/customer/${c._id}`))} />
    </View>
  );
}
