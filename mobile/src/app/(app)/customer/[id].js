import { useState } from 'react';
import { Linking, RefreshControl, Text, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { api } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { useApi } from '../../../lib/hooks';
import { date, dateTime, money, number, PAYMENT_LABELS } from '../../../lib/format';
import { waLink } from '../../../lib/whatsapp';
import CustomerForm from '../../../components/CustomerForm';
import { toast } from '../../../components/Toast';
import { Badge, Button, Card, ConfirmSheet, EmptyState, ErrorState, KeyValue, ListRow, Loading, Muted, Row, Screen, StatCard } from '../../../components/ui';
import { colors, ink } from '../../../lib/theme';

export default function CustomerDetail() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { settings, isAdmin } = useAuth();
  const { data: c, raw, loading, refreshing, error, reload, refresh } = useApi(`/customers/${id}`);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  if (error && !c) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !c) return <Loading />;
  if (!c) return null;
  const purchases = raw?.purchases || [];

  const open = (url) => Linking.openURL(url).catch(() => toast.error('Could not open the app'));

  const remove = async () => {
    try {
      const res = await api.delete(`/customers/${id}`);
      toast.success(res.message || 'Customer deleted');
      setDeleteOpen(false);
      router.back();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
      <Stack.Screen options={{ title: c.name }} />

      <Card accent="sky">
        <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text }}>{c.name}</Text>
        <Muted>Customer since {date(c.createdAt)}</Muted>
        <Row style={{ marginTop: 8, flexWrap: 'wrap' }}>
          {c.whatsappOptIn ? <Badge color="green">WhatsApp offers: yes</Badge> : <Badge color="gray">WhatsApp offers: no</Badge>}
        </Row>
        <View style={{ marginTop: 10 }}>
          <KeyValue label="Mobile" value={c.mobile} />
          {!!c.email && <KeyValue label="Email" value={c.email} />}
          {!!c.address && <KeyValue label="Address" value={c.address} />}
          {!!c.notes && <KeyValue label="Notes" value={c.notes} />}
        </View>
        <Row style={{ marginTop: 12, flexWrap: 'wrap' }}>
          <Button title="Call" icon="call-outline" size="sm" variant="outline" onPress={() => open(`tel:${c.mobile}`)} />
          <Button title="WhatsApp" icon="logo-whatsapp" size="sm" variant="success" onPress={() => open(waLink(c.mobile, settings?.whatsappCountryCode || '91'))} />
          <Button title="Edit" icon="create-outline" size="sm" variant="outline" onPress={() => setEditOpen(true)} />
          {isAdmin && <Button title="Delete" icon="trash-outline" size="sm" variant="danger-outline" onPress={() => setDeleteOpen(true)} />}
        </Row>
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <StatCard style={{ width: '48%' }} icon="wallet-outline" tone="emerald" label="Total spent" value={money(c.totalSpent)} />
        <StatCard style={{ width: '48%' }} icon="receipt-outline" tone="violet" label="Bills" value={number(c.totalPurchases)} footnote={c.lastPurchaseAt ? `Last ${date(c.lastPurchaseAt)}` : undefined} />
        <StatCard style={{ width: '48%' }} icon="star-outline" tone="amber" label="Loyalty points" value={number(c.loyaltyPoints)} />
        <StatCard style={{ width: '48%' }} icon="trending-up-outline" tone="sky" label="Average bill" value={money(c.totalPurchases ? c.totalSpent / c.totalPurchases : 0)} />
      </View>

      <Card accent="violet" title={`Purchases (${purchases.length})`} bodyStyle={{ paddingHorizontal: 0 }}>
        {purchases.length ? (
          purchases.map((s) => {
            const cancelled = s.status === 'CANCELLED';
            return (
              <ListRow
                key={s._id}
                onPress={() => router.push(`/invoice/${s._id}`)}
                title={s.invoiceNo}
                subtitle={`${dateTime(s.createdAt)}\n${s.items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}`}
                right={
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Text style={{ fontWeight: '700', color: cancelled ? ink[400] : colors.text, textDecorationLine: cancelled ? 'line-through' : 'none' }}>{money(s.grandTotal)}</Text>
                    {cancelled ? <Badge color="red">Cancelled</Badge> : <Badge color="blue">{PAYMENT_LABELS[s.paymentMethod]}</Badge>}
                  </View>
                }
              />
            );
          })
        ) : (
          <EmptyState icon="bag-outline" title="No purchases yet" />
        )}
      </Card>

      <CustomerForm visible={editOpen} customer={c} onClose={() => setEditOpen(false)} onSaved={reload} />
      <ConfirmSheet
        visible={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={remove}
        title="Delete customer?"
        message={`Remove ${c.name}? Their past invoices are kept.`}
        confirmLabel="Delete"
      />
    </Screen>
  );
}
