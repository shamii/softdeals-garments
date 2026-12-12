import { useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useAuth } from '../../lib/auth';
import { useApi } from '../../lib/hooks';
import { compactMoney, date, money, money0, number, PAYMENT_LABELS } from '../../lib/format';
import { toast } from '../../components/Toast';
import { BarChart, Button, Card, EmptyState, ErrorState, KeyValue, Loading, Muted, Row, Screen, Segmented, ShareBar, StatCard } from '../../components/ui';
import { colors, tones } from '../../lib/theme';

const PERIODS = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
];

const LABEL = {
  daily: (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
  weekly: (d) => `Wk ${new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`,
  monthly: (d) => new Date(d).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
};

const PAY_COLORS = [tones.emerald.solid, tones.sky.solid, tones.violet.solid, tones.amber.solid];
const CAT_COLORS = [tones.violet.solid, tones.pink.solid, tones.sky.solid, tones.teal.solid, tones.amber.solid, tones.indigo.solid];

function reportHtml(data, period, shopName) {
  const rows = data.rows
    .map((r) => `<tr><td>${LABEL[period](r.period)}</td><td>${r.invoices}</td><td>${r.items}</td><td>${money(r.gross)}</td><td>${money(r.discount)}</td><td>${money(r.gst)}</td><td><b>${money(r.revenue)}</b></td><td>${money(r.profit)}</td></tr>`)
    .join('');
  const s = data.summary;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body{font-family:-apple-system,Roboto,Arial,sans-serif;font-size:12px;color:#1c2131;margin:24px}
    h1{font-size:20px;margin:0} table{width:100%;border-collapse:collapse;margin-top:16px}
    th{background:#2d3648;color:#fff;text-align:right;padding:6px;font-size:11px} th:first-child,td:first-child{text-align:left}
    td{border-bottom:1px solid #e6e8ef;padding:6px;text-align:right} .s{display:flex;gap:24px;margin-top:12px;flex-wrap:wrap}
    .s div{min-width:110px} .s b{display:block;font-size:15px}
  </style></head><body>
  <h1>${shopName || 'Sales'} — ${period} sales report</h1>
  <div style="color:#737b94">${date(data.from)} – ${date(data.to)}</div>
  <div class="s"><div>Revenue<b>${money(s.revenue)}</b></div><div>Profit<b>${money(s.profit)}</b></div><div>Invoices<b>${s.invoices}</b></div><div>Items sold<b>${s.items}</b></div><div>Average bill<b>${money(s.avgBill)}</b></div><div>GST<b>${money(s.gst)}</b></div><div>Cancelled<b>${s.cancelled}</b></div></div>
  <table><thead><tr><th>Period</th><th>Bills</th><th>Items</th><th>Gross</th><th>Discount</th><th>GST</th><th>Revenue</th><th>Profit</th></tr></thead><tbody>${rows}</tbody></table>
  </body></html>`;
}

export default function Reports() {
  const { settings, isAdmin } = useAuth();
  const [period, setPeriod] = useState('daily');
  const { data, loading, refreshing, error, reload, refresh } = useApi('/reports/sales', { period });
  const [sharing, setSharing] = useState(false);

  const share = async () => {
    setSharing(true);
    try {
      const { uri } = await Print.printToFileAsync({ html: reportHtml(data, period, settings?.shopName) });
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: '.pdf', dialogTitle: 'Sales report' });
    } catch (err) {
      toast.error(err.message || 'Could not create the report');
    } finally {
      setSharing(false);
    }
  };

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
      <Segmented value={period} onChange={setPeriod} options={PERIODS} />
      <Row style={{ justifyContent: 'space-between', marginVertical: 12 }}>
        <Muted>{data ? `${date(data.from)} – ${date(data.to)}` : ' '}</Muted>
        <Button title="Share PDF" icon="share-outline" size="sm" variant="outline" disabled={!data?.rows?.length} loading={sharing} onPress={share} />
      </Row>

      {error && !data ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading && !data ? (
        <Loading />
      ) : !data ? null : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <StatCard style={{ width: '48%' }} icon="cash-outline" tone="emerald" label="Revenue" value={money0(data.summary.revenue)} />
            {isAdmin && <StatCard style={{ width: '48%' }} icon="trending-up-outline" tone="violet" label="Profit" value={money0(data.summary.profit)} footnote={data.summary.revenue ? `${Math.round((data.summary.profit / data.summary.revenue) * 100)}% margin` : undefined} />}
            <StatCard style={{ width: '48%' }} icon="receipt-outline" tone="sky" label="Invoices" value={number(data.summary.invoices)} footnote={`Avg ${money0(data.summary.avgBill)}`} />
            <StatCard style={{ width: '48%' }} icon="bag-handle-outline" tone="amber" label="Items sold" value={number(data.summary.items)} />
            <StatCard style={{ width: '48%' }} icon="pricetag-outline" tone="pink" label="Discounts" value={money0(data.summary.discount)} footnote={`GST ${money0(data.summary.gst)}`} />
            <StatCard style={{ width: '48%' }} icon="ban-outline" tone="red" label="Cancelled" value={number(data.summary.cancelled)} footnote="Excluded from totals" />
          </View>

          <Card accent="violet" title={`Revenue by ${{ daily: 'day', weekly: 'week', monthly: 'month' }[period]}`}>
            {data.rows.length ? (
              <BarChart data={data.rows.map((r) => ({ label: LABEL[period](r.period), value: r.revenue }))} formatValue={compactMoney} labelEvery={period === 'daily' ? 5 : 2} />
            ) : (
              <EmptyState title="No sales in this range" />
            )}
          </Card>

          {data.payments?.length > 0 && (
            <Card accent="emerald" title="Payment methods">
              {data.payments.map((p, i) => (
                <ShareBar key={p._id} label={PAYMENT_LABELS[p._id] || p._id} value={p.amount} total={data.summary.revenue} color={PAY_COLORS[i % PAY_COLORS.length]} right={`${money0(p.amount)} · ${p.count}`} />
              ))}
            </Card>
          )}

          {data.categories?.length > 0 && (
            <Card accent="pink" title="Sales by category">
              {data.categories.map((c, i) => (
                <ShareBar key={c._id || i} label={c._id || 'Other'} value={c.revenue} total={data.summary.revenue} color={CAT_COLORS[i % CAT_COLORS.length]} right={`${money0(c.revenue)} · ${number(c.quantity)} pcs`} />
              ))}
            </Card>
          )}

          {data.topProducts?.length > 0 && (
            <Card accent="amber" title="Top products">
              {data.topProducts.map((p, i) => (
                <Row key={`${p._id}-${i}`} style={{ paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, justifyContent: 'space-between' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '600', color: colors.text }} numberOfLines={1}>
                      {i + 1}. {p.name}
                    </Text>
                    <Muted>
                      {p._id}
                      {p.size ? ` · ${p.size}` : ''} · {number(p.quantity)} sold
                    </Muted>
                  </View>
                  <Text style={{ fontWeight: '700', color: colors.text }}>{money0(p.revenue)}</Text>
                </Row>
              ))}
            </Card>
          )}

          {data.rows.length > 0 && (
            <Card title="Breakdown">
              {[...data.rows].reverse().map((r, i) => (
                <View key={r.period} style={{ paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Text style={{ fontWeight: '600', color: colors.text }}>{LABEL[period](r.period)}</Text>
                    <Text style={{ fontWeight: '700', color: colors.text }}>{money(r.revenue)}</Text>
                  </Row>
                  <Muted>
                    {r.invoices} bills · {r.items} items{r.discount ? ` · disc ${money0(r.discount)}` : ''}
                    {isAdmin ? ` · profit ${money0(r.profit)}` : ''}
                  </Muted>
                </View>
              ))}
            </Card>
          )}
          {isAdmin && <KeyValue label="Cost of goods sold" value={money(data.rows.reduce((a, r) => a + (r.cost || 0), 0))} />}
        </>
      )}
    </Screen>
  );
}
