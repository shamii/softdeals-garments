import { useState } from 'react';
import { Linking, RefreshControl, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { api } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';
import { useApi } from '../../../lib/hooks';
import { dateTime, money, number, PAYMENT_LABELS } from '../../../lib/format';
import { a4InvoiceHtml, amountInWords, invoiceText, thermalReceiptHtml } from '../../../lib/invoiceHtml';
import { toast } from '../../../components/Toast';
import { Badge, Button, Card, ConfirmSheet, Divider, ErrorState, KeyValue, Loading, Muted, Notice, Row, Screen } from '../../../components/ui';
import { colors, ink } from '../../../lib/theme';

const waNumber = (mobile, cc = '91') => {
  const d = String(mobile || '').replace(/\D/g, '');
  if (d.length === 10) return `${String(cc).replace(/\D/g, '') || '91'}${d}`;
  return d.replace(/^0+/, '');
};

export default function InvoiceDetail() {
  const { id } = useLocalSearchParams();
  const { settings, isAdmin } = useAuth();
  const { data: sale, loading, refreshing, error, reload, refresh, setData } = useApi(`/sales/${id}`);
  const [busy, setBusy] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);

  if (error && !sale) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !sale) return <Loading />;
  if (!sale) return null;

  const shop = settings || {};
  const cancelled = sale.status === 'CANCELLED';
  const discount = sale.itemDiscountTotal + sale.overallDiscountAmount;

  const sharePdf = async (kind) => {
    setBusy(kind);
    try {
      const html = kind === 'thermal' ? thermalReceiptHtml(sale, shop) : a4InvoiceHtml(sale, shop);
      const { uri } = await Print.printToFileAsync(kind === 'thermal' ? { html, width: 227, height: 842 } : { html });
      if (!(await Sharing.isAvailableAsync())) return toast.error('Sharing is not available on this device');
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: '.pdf', dialogTitle: `Invoice ${sale.invoiceNo}` });
    } catch (err) {
      toast.error(err.message || 'Could not create the PDF');
    } finally {
      setBusy('');
    }
  };

  const print = async () => {
    setBusy('print');
    try {
      await Print.printAsync({ html: a4InvoiceHtml(sale, shop) });
    } catch (err) {
      if (!/cancel/i.test(err?.message || '')) toast.error(err.message || 'Printing failed');
    } finally {
      setBusy('');
    }
  };

  const whatsapp = async () => {
    const text = encodeURIComponent(invoiceText(sale, shop));
    const phone = waNumber(sale.customerMobile, shop.whatsappCountryCode);
    const url = phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
    try {
      await Linking.openURL(url);
    } catch {
      toast.error('Could not open WhatsApp');
    }
  };

  const cancel = async (reason) => {
    try {
      const res = await api.post(`/sales/${id}/cancel`, { reason });
      toast.success(res.message || 'Invoice cancelled and stock returned');
      setCancelOpen(false);
      if (res.data) setData(res.data);
      else reload();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
      <Stack.Screen options={{ title: sale.invoiceNo }} />

      {cancelled && (
        <Notice tone="red" icon="close-circle">
          Cancelled{sale.cancelledAt ? ` on ${dateTime(sale.cancelledAt)}` : ''}
          {sale.cancelReason ? ` — ${sale.cancelReason}` : ''}. Stock was returned.
        </Notice>
      )}

      <Card accent="violet">
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 12, color: colors.muted, fontWeight: '700', letterSpacing: 0.5 }}>{sale.gstEnabled ? 'TAX INVOICE' : 'INVOICE'}</Text>
            <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text, fontFamily: 'monospace' }}>{sale.invoiceNo}</Text>
            <Muted>{dateTime(sale.createdAt)}</Muted>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 4 }}>
            <Text style={{ fontSize: 22, fontWeight: '800', color: cancelled ? ink[400] : colors.text, textDecorationLine: cancelled ? 'line-through' : 'none' }}>{money(sale.grandTotal)}</Text>
            {cancelled ? <Badge color="red">Cancelled</Badge> : <Badge color="blue">{PAYMENT_LABELS[sale.paymentMethod]}</Badge>}
          </View>
        </Row>
        <Divider />
        <KeyValue label="Customer" value={sale.customerName || 'Walk-in customer'} />
        {!!sale.customerMobile && <KeyValue label="Mobile" value={sale.customerMobile} />}
        {!!sale.createdByName && <KeyValue label="Billed by" value={sale.createdByName} />}
        {!!sale.paymentReference && <KeyValue label="Reference" value={sale.paymentReference} />}
        {!!sale.notes && <KeyValue label="Notes" value={sale.notes} />}
      </Card>

      <Card accent="sky" title={`Items (${number(sale.totalQuantity)})`}>
        {sale.items.map((i, idx) => (
          <View key={idx} style={{ paddingVertical: 8, borderTopWidth: idx ? 1 : 0, borderTopColor: colors.border }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '600', color: colors.text }}>{i.name}</Text>
                <Muted>
                  {i.code} · {i.size}
                  {i.color ? ` · ${i.color}` : ''}
                </Muted>
                <Muted>
                  {i.quantity} × {money(i.rate)}
                  {i.discountAmount ? `  (−${money(i.discountAmount)})` : ''}
                </Muted>
              </View>
              <Text style={{ fontWeight: '700', color: colors.text }}>{money(i.total)}</Text>
            </Row>
          </View>
        ))}
      </Card>

      <Card accent="emerald" title="Totals">
        <KeyValue label="Subtotal" value={money(sale.subtotal)} />
        {discount > 0 && <KeyValue label="Discount" value={`−${money(discount)}`} color={colors.success} />}
        {sale.gstEnabled && (
          <>
            <KeyValue label="Taxable amount" value={money(sale.taxableAmount)} />
            <KeyValue label={`CGST @ ${sale.gstRate / 2}%`} value={money(sale.cgst)} />
            <KeyValue label={`SGST @ ${sale.gstRate / 2}%`} value={money(sale.sgst)} />
          </>
        )}
        {sale.roundOff !== 0 && <KeyValue label="Round off" value={`${sale.roundOff > 0 ? '+' : ''}${money(sale.roundOff)}`} />}
        <Divider />
        <KeyValue label="Grand total" value={money(sale.grandTotal)} bold />
        {sale.paymentMethod === 'CASH' && sale.amountReceived > 0 && (
          <>
            <KeyValue label="Cash received" value={money(sale.amountReceived)} />
            <KeyValue label="Change returned" value={money(sale.changeReturned)} />
          </>
        )}
        {sale.loyaltyPointsEarned > 0 && <KeyValue label="Points earned" value={String(sale.loyaltyPointsEarned)} />}
        <Muted style={{ marginTop: 8 }}>Rupees {amountInWords(sale.grandTotal)} only</Muted>
      </Card>

      <Card title="Share & print">
        <View style={{ gap: 8 }}>
          <Button title="Share PDF (A4 invoice)" icon="document-text-outline" variant="brand" loading={busy === 'a4'} disabled={!!busy} onPress={() => sharePdf('a4')} />
          <Button title="Share receipt (80mm)" icon="receipt-outline" variant="outline" loading={busy === 'thermal'} disabled={!!busy} onPress={() => sharePdf('thermal')} />
          <Button title="Print" icon="print-outline" variant="outline" loading={busy === 'print'} disabled={!!busy} onPress={print} />
          <Button title={sale.customerMobile ? 'Send bill on WhatsApp' : 'Share bill on WhatsApp'} icon="logo-whatsapp" variant="success" onPress={whatsapp} />
        </View>
      </Card>

      {isAdmin && !cancelled && <Button title="Cancel invoice" icon="close-circle-outline" variant="danger-outline" onPress={() => setCancelOpen(true)} />}

      <ConfirmSheet
        visible={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={cancel}
        title={`Cancel ${sale.invoiceNo}?`}
        message="The items go back into stock and the invoice is marked cancelled. This cannot be undone."
        confirmLabel="Cancel invoice"
        requireReason
        reasonLabel="Reason for cancelling"
      />
    </Screen>
  );
}
