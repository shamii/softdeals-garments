import { useMemo, useState } from 'react';
import { ActivityIndicator, Linking, RefreshControl, Text, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { api } from '../../../lib/api';
import { useApi } from '../../../lib/hooks';
import { date, dateTime, number } from '../../../lib/format';
import { AUDIENCE_LABELS } from '../../../lib/whatsapp';
import WhatsAppPreview from '../../../components/WhatsAppPreview';
import { toast } from '../../../components/Toast';
import { Badge, Button, Card, ConfirmSheet, ErrorState, IconButton, Loading, Muted, Notice, Row, Screen, Segmented } from '../../../components/ui';
import { colors, ink } from '../../../lib/theme';

const STATUS = {
  pending: { color: 'gray', label: 'Not sent' },
  opened: { color: 'amber', label: 'Opened in WhatsApp' },
  sent: { color: 'green', label: 'Sent' },
  failed: { color: 'red', label: 'Failed' },
};

export default function OfferDetail() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { data: offer, raw, loading, refreshing, error, reload, refresh, setData } = useApi(`/offers/${id}`);
  const [filter, setFilter] = useState('todo');
  const [auto, setAuto] = useState(null);
  const [sendingId, setSendingId] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const apiEnabled = raw?.apiEnabled;

  const recipients = useMemo(() => {
    const list = offer?.recipients || [];
    if (filter === 'todo') return list.filter((r) => r.status !== 'sent');
    if (filter === 'sent') return list.filter((r) => r.status === 'sent');
    return list;
  }, [offer, filter]);

  if (error && !offer) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !offer) return <Loading />;
  if (!offer) return null;

  const total = offer.recipients.length;
  const sentCount = offer.recipients.filter((r) => r.status === 'sent').length;
  const failedCount = offer.recipients.filter((r) => r.status === 'failed').length;
  const pct = total ? Math.round((sentCount / total) * 100) : 0;
  const nextUp = offer.recipients.find((r) => r.status === 'pending' || r.status === 'opened');
  const busy = !!auto || !!sendingId;

  const patch = (rid, changes) => setData((o) => ({ ...o, recipients: o.recipients.map((r) => (r._id === rid ? { ...r, ...changes } : r)) }));

  const mark = async (r, status) => {
    const prev = r.status;
    patch(r._id, { status });
    try {
      await api.post(`/offers/${id}/recipients/${r._id}`, { status });
    } catch (err) {
      patch(r._id, { status: prev });
      toast.error(err.message);
    }
  };

  // Click-to-send: opens WhatsApp with the message typed; the user presses Send there, then marks it sent here.
  const openWa = async (r) => {
    try {
      await Linking.openURL(r.link);
      if (r.status === 'pending') mark(r, 'opened');
    } catch {
      toast.error('Could not open WhatsApp');
    }
  };

  // Sends one customer's offer through the WhatsApp API (Twilio) without leaving the app.
  const sendOne = async (r) => {
    setSendingId(r._id);
    try {
      const res = await api.post(`/offers/${id}/send-api`, { recipientId: r._id });
      if (res.data.sent) toast.success(`Offer sent to ${r.name}`);
      else toast.error(res.data.errors?.[0]?.error || `Could not send to ${r.name}`, { duration: 8000 });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSendingId(null);
      reload();
    }
  };

  const sendAll = async (retryFailed = false) => {
    let totals = { sent: 0, failed: 0 };
    setAuto(totals);
    try {
      for (let guard = 0; guard < 400; guard++) {
        const res = await api.post(`/offers/${id}/send-api`, { retryFailed: retryFailed && guard === 0 }, { timeout: 60000 });
        totals = { sent: totals.sent + res.data.sent, failed: totals.failed + res.data.failed };
        setAuto(totals);
        if (!res.data.remaining || res.data.sent + res.data.failed === 0) break;
      }
      toast.success(`Sent ${number(totals.sent)}${totals.failed ? `, ${number(totals.failed)} failed` : ''}`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setAuto(null);
      reload();
    }
  };

  const remove = async () => {
    try {
      await api.delete(`/offers/${id}`);
      toast.success('Offer deleted');
      setConfirmDelete(false);
      router.back();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
      <Stack.Screen options={{ title: offer.title, headerRight: () => <IconButton icon="trash-outline" color={colors.danger} onPress={() => setConfirmDelete(true)} label="Delete offer" /> }} />

      <Muted style={{ marginBottom: 12 }}>
        {AUDIENCE_LABELS[offer.audience]} · created {dateTime(offer.createdAt)}
        {offer.validTill ? ` · valid till ${date(offer.validTill)}` : ''}
      </Muted>

      <Card accent="emerald" title="Send progress">
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <Text style={{ fontSize: 28, fontWeight: '800', color: colors.text }}>
            {number(sentCount)} <Text style={{ fontSize: 16, color: ink[400] }}>/ {number(total)} sent</Text>
          </Text>
          <Text style={{ color: colors.success, fontWeight: '700' }}>{pct}%</Text>
        </Row>
        <View style={{ height: 10, borderRadius: 99, backgroundColor: ink[100], marginTop: 10, overflow: 'hidden' }}>
          <View style={{ width: `${pct}%`, height: '100%', backgroundColor: colors.whatsapp, borderRadius: 99 }} />
        </View>
        <Row style={{ flexWrap: 'wrap', marginTop: 10 }}>
          {Object.entries(offer.counts || {}).map(([k, v]) => v > 0 && <Badge key={k} color={STATUS[k].color}>{`${STATUS[k].label}: ${number(v)}`}</Badge>)}
        </Row>

        <View style={{ gap: 8, marginTop: 14 }}>
          {nextUp && (
            <Button
              title={`Send next: ${nextUp.name}`}
              icon={apiEnabled ? 'send' : 'logo-whatsapp'}
              variant="success"
              disabled={busy}
              loading={sendingId === nextUp._id}
              onPress={() => (apiEnabled ? sendOne(nextUp) : openWa(nextUp))}
            />
          )}
          {apiEnabled && nextUp && (
            <Button title={auto ? `Sending… ${auto.sent} sent${auto.failed ? `, ${auto.failed} failed` : ''}` : `Send all automatically (${raw?.provider === 'twilio' ? 'Twilio' : 'API'})`} icon="flash" variant="brand" loading={!!auto} disabled={busy} onPress={() => sendAll(false)} />
          )}
          {apiEnabled && failedCount > 0 && <Button title={`Retry ${failedCount} failed`} icon="refresh" variant="outline" disabled={busy} onPress={() => sendAll(true)} />}
        </View>
        {!apiEnabled && <Muted style={{ marginTop: 10 }}>WhatsApp opens with the message ready. Press Send there, then come back and tick the customer as sent.</Muted>}
      </Card>

      <Card accent="sky" title="Message">
        <WhatsAppPreview text={offer.recipients[0]?.text || offer.message} />
      </Card>

      {failedCount > 0 && <Notice tone="red" icon="alert-circle">{`${failedCount} message${failedCount === 1 ? '' : 's'} failed. Tap a customer to see why.`}</Notice>}

      <Segmented
        value={filter}
        onChange={setFilter}
        style={{ marginBottom: 10 }}
        options={[
          { value: 'todo', label: `To send (${total - sentCount})` },
          { value: 'sent', label: `Sent (${sentCount})` },
          { value: 'all', label: 'All' },
        ]}
      />

      <Card bodyStyle={{ paddingVertical: 4 }}>
        {recipients.length === 0 ? (
          <Muted style={{ textAlign: 'center', padding: 16 }}>{filter === 'todo' ? 'Everyone has been sent this offer 🎉' : 'Nobody here yet.'}</Muted>
        ) : (
          recipients.map((r, i) => (
            <View key={r._id} style={{ paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '600', color: colors.text }}>{r.name}</Text>
                  <Muted>
                    {r.mobile}
                    {r.sentAt ? ` · ${dateTime(r.sentAt)}` : ''}
                    {r.deliveryStatus ? ` · ${r.deliveryStatus}` : ''}
                  </Muted>
                  <Row style={{ marginTop: 4 }}>
                    <Badge color={STATUS[r.status].color}>{STATUS[r.status].label}</Badge>
                  </Row>
                </View>
                <Row gap={4}>
                  {sendingId === r._id ? (
                    <ActivityIndicator color={colors.whatsapp} style={{ marginHorizontal: 10 }} />
                  ) : (
                    r.status !== 'sent' && apiEnabled && <Button title={r.status === 'failed' ? 'Retry' : 'Send'} size="sm" variant="success" disabled={busy} onPress={() => sendOne(r)} />
                  )}
                  <IconButton icon="logo-whatsapp" color={colors.whatsapp} onPress={() => openWa(r)} label="Open in WhatsApp" />
                  {!apiEnabled &&
                    (r.status === 'sent' ? (
                      <IconButton icon="arrow-undo-outline" onPress={() => mark(r, 'pending')} label="Mark not sent" />
                    ) : (
                      <IconButton icon="checkmark-circle-outline" color={colors.success} onPress={() => mark(r, 'sent')} label="Mark sent" />
                    ))}
                </Row>
              </Row>
              {!!r.error && r.status === 'failed' && <Text style={{ color: colors.danger, fontSize: 12, marginTop: 4 }}>{r.error}</Text>}
            </View>
          ))
        )}
      </Card>

      <ConfirmSheet visible={confirmDelete} onClose={() => setConfirmDelete(false)} onConfirm={remove} title="Delete this offer?" message="The offer and its send list are removed. Messages already sent cannot be recalled." confirmLabel="Delete" />
    </Screen>
  );
}
