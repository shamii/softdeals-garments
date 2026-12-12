import { RefreshControl, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useApi } from '../../../lib/hooks';
import { useAuth } from '../../../lib/auth';
import { Badge, BarChart, Button, Card, EmptyState, ErrorState, ListRow, Loading, Muted, Screen, ShareBar, StatCard, StockBadge } from '../../../components/ui';
import { compactMoney, date, dateTime, money, money0, number, PAYMENT_LABELS, pctChange } from '../../../lib/format';
import { colors, ink, tones } from '../../../lib/theme';

const PAY_COLORS = [tones.emerald.solid, tones.sky.solid, tones.violet.solid, tones.amber.solid];

export default function Dashboard() {
  const router = useRouter();
  const { user, settings } = useAuth();
  const { data: d, loading, error, reload, refreshing, refresh } = useApi('/reports/dashboard');

  if (error && !d) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !d) return <Loading />;
  if (!d) return null;

  const trendTotal = d.trend.reduce((s, x) => s + x.revenue, 0);
  const payTotal = d.payments.reduce((s, p) => s + p.amount, 0);

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
      <View style={{ marginBottom: 14 }}>
        <Text style={{ fontSize: 22, fontWeight: '700', color: colors.text }}>Hello, {user?.name?.split(' ')[0]} 👋</Text>
        <Muted>
          {settings?.shopName || 'Your shop'} · {date(new Date())}
        </Muted>
      </View>

      <Button title="New bill" icon="cart" variant="brand" size="lg" onPress={() => router.navigate('/pos')} style={{ marginBottom: 14 }} />

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <StatCard icon="pricetag" tone="violet" label="Total products" value={number(d.stock.products)} footnote="Active SKUs" onPress={() => router.navigate('/products')} />
        <StatCard icon="cube" tone="sky" label="Total stock" value={number(d.stock.units)} footnote={`Worth ${compactMoney(d.stock.stockValue)} at cost`} onPress={() => router.push('/inventory')} />
        <StatCard icon="cash" tone="emerald" label="Today's sales" value={money0(d.today.revenue)} trend={pctChange(d.today.revenue, d.yesterday.revenue)} footnote={`${d.today.count} bills`} onPress={() => router.navigate('/sales')} />
        <StatCard icon="calendar" tone="pink" label="Monthly sales" value={compactMoney(d.month.revenue)} trend={pctChange(d.month.revenue, d.lastMonth.revenue)} footnote={`${d.month.count} bills`} onPress={() => router.push('/reports')} />
        <StatCard icon="wallet" tone="indigo" label="Total revenue" value={compactMoney(d.allTime.revenue)} footnote={`${number(d.allTime.count)} bills all time`} onPress={() => router.push('/reports')} />
        <StatCard icon="warning" tone="amber" label="Low stock" value={number(d.stock.lowStock + d.stock.outOfStock)} footnote={`${d.stock.outOfStock} out of stock`} onPress={() => router.push('/inventory?tab=low')} />
      </View>

      <Card accent="indigo" title="Sales, last 14 days" action={<Muted>{money0(trendTotal)} total</Muted>}>
        <BarChart data={d.trend.map((t) => ({ label: t.date.slice(8), value: t.revenue }))} color={tones.indigo.solid} formatValue={money0} labelEvery={2} />
      </Card>

      <Card accent="sky" title="Payment methods" action={<Muted>This month</Muted>}>
        {d.payments.length ? (
          d.payments.map((p, i) => <ShareBar key={p._id} label={`${PAYMENT_LABELS[p._id] || p._id} · ${p.count} bills`} value={p.amount} total={payTotal} color={PAY_COLORS[i % PAY_COLORS.length]} right={money0(p.amount)} />)
        ) : (
          <Muted>No sales this month.</Muted>
        )}
      </Card>

      <Card accent="emerald" title="Recent transactions" bodyStyle={{ padding: 0 }} action={<Text style={{ color: colors.brand, fontWeight: '600' }} onPress={() => router.navigate('/sales')}>View all</Text>}>
        {d.recent.length ? (
          d.recent.map((s) => (
            <ListRow
              key={s._id}
              title={s.invoiceNo}
              subtitle={`${s.customerName || 'Walk-in customer'} · ${dateTime(s.createdAt)}`}
              onPress={() => router.push(`/invoice/${s._id}`)}
              right={
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text style={{ fontWeight: '700', color: s.status === 'CANCELLED' ? ink[400] : colors.text, textDecorationLine: s.status === 'CANCELLED' ? 'line-through' : 'none' }}>{money(s.grandTotal)}</Text>
                  {s.status === 'CANCELLED' ? <Badge color="red">Cancelled</Badge> : <Badge color="blue">{PAYMENT_LABELS[s.paymentMethod]}</Badge>}
                </View>
              }
            />
          ))
        ) : (
          <EmptyState icon="receipt-outline" title="No sales yet" text="Bills you create in New Bill will show up here." />
        )}
      </Card>

      <Card accent="red" title="Low stock items" bodyStyle={{ padding: 0 }} action={<Text style={{ color: colors.brand, fontWeight: '600' }} onPress={() => router.push('/inventory?tab=low')}>View all</Text>}>
        {d.lowStock.length ? (
          d.lowStock.map((p) => (
            <ListRow key={p._id} title={p.name} subtitle={`${p.code} · ${p.size}${p.color ? ` · ${p.color}` : ''}`} onPress={() => router.push(`/product/${p._id}`)} right={<StockBadge quantity={p.quantity} threshold={p.lowStockThreshold} />} />
          ))
        ) : (
          <EmptyState icon="checkmark-circle-outline" title="All stocked up" text="No products are below their low-stock level." />
        )}
      </Card>

      <Card accent="amber" title="Top selling items" bodyStyle={{ padding: 0 }} action={<Muted>This month</Muted>}>
        {d.topProducts.length ? (
          d.topProducts.map((p, i) => (
            <ListRow
              key={p._id}
              left={
                <View style={{ width: 26, height: 26, borderRadius: 99, backgroundColor: tones.amber.bg, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: tones.amber.fg, fontWeight: '700', fontSize: 12 }}>{i + 1}</Text>
                </View>
              }
              title={p.name}
              subtitle={`${p._id} · ${p.size} · ${number(p.quantity)} sold`}
              right={<Text style={{ fontWeight: '700', color: colors.text }}>{money0(p.revenue)}</Text>}
            />
          ))
        ) : (
          <EmptyState title="No sales this month yet" />
        )}
      </Card>
    </Screen>
  );
}
