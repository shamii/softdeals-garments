import { useMemo, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useApi, useDebounce } from '../../lib/hooks';
import { date, isoDate, money, number } from '../../lib/format';
import { AUDIENCE_LABELS, OFFER_TEMPLATES, renderOffer } from '../../lib/whatsapp';
import { toast } from '../../components/Toast';
import { Badge, Button, Card, Chip, EmptyState, ErrorState, Field, Input, KeyboardView, ListRow, Loading, Muted, Notice, Row, Screen } from '../../components/ui';
import { colors, tones } from '../../lib/theme';
import WhatsAppPreview from '../../components/WhatsAppPreview';

const inDays = (n) => isoDate(new Date(Date.now() + n * 86400000));
const VALIDITY = [3, 7, 15, 30];

export default function Offers() {
  const router = useRouter();
  const { settings } = useAuth();
  const { data: config } = useApi('/offers/config');
  const { data: campaigns, loading, refreshing, error, reload, refresh } = useApi('/offers');
  const [form, setForm] = useState({ title: OFFER_TEMPLATES[0].title, message: OFFER_TEMPLATES[0].message, validTill: inDays(7), audience: 'all', minSpent: '5000', inactiveDays: '30', minPoints: '100' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const audienceParams = useMemo(
    () => ({
      audience: form.audience,
      ...(form.audience === 'top' && { minSpent: form.minSpent || 0 }),
      ...(form.audience === 'inactive' && { inactiveDays: form.inactiveDays || 30 }),
      ...(form.audience === 'loyal' && { minPoints: form.minPoints || 0 }),
    }),
    [form.audience, form.minSpent, form.inactiveDays, form.minPoints]
  );
  const debounced = useDebounce(audienceParams, 300);
  const { data: audience } = useApi('/offers/audience', debounced);

  const sampleName = audience?.sample?.[0]?.name || 'Priya';
  const preview = renderOffer(form.message, { name: sampleName, shop: settings?.shopName, validTill: form.validTill });
  const validDate = !form.validTill || /^\d{4}-\d{2}-\d{2}$/.test(form.validTill);

  const insert = (token) => setForm((f) => ({ ...f, message: `${f.message}${f.message.endsWith(' ') || !f.message ? '' : ' '}${token}` }));

  const create = async () => {
    if (form.title.trim().length < 2) return toast.error('Give the offer a title');
    if (form.message.trim().length < 5) return toast.error('Write the offer message');
    if (!validDate) return toast.error('Valid till must be a date like 2026-12-31');
    setBusy(true);
    try {
      const res = await api.post('/offers', { title: form.title.trim(), message: form.message.trim(), validTill: form.validTill || undefined, ...audienceParams });
      toast.success(res.message);
      reload();
      router.push(`/offer/${res.data._id}`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardView>
      <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
        <Row gap={10} style={{ marginBottom: 14 }}>
          <View style={{ flex: 1, backgroundColor: tones.emerald.bg, borderColor: tones.emerald.border, borderWidth: 1, borderRadius: 14, padding: 10 }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: tones.emerald.fg }}>Opted-in</Text>
            <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>{config ? `${number(config.optedIn)} / ${number(config.totalCustomers)}` : '—'}</Text>
          </View>
          <View style={{ flex: 1, backgroundColor: config?.apiEnabled ? tones.violet.bg : tones.amber.bg, borderColor: config?.apiEnabled ? tones.violet.border : tones.amber.border, borderWidth: 1, borderRadius: 14, padding: 10 }}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: config?.apiEnabled ? tones.violet.fg : tones.amber.fg }}>Automatic sending</Text>
            <Text style={{ fontSize: 13, color: colors.text, marginTop: 2 }}>{config ? (config.apiEnabled ? `On (${config.provider === 'twilio' ? 'Twilio' : 'Cloud API'})` : 'Off: click-to-send') : '—'}</Text>
          </View>
        </Row>

        {config && config.optedIn === 0 && (
          <Notice>No customers have agreed to WhatsApp offers yet. Open a customer, tap Edit and tick “Agreed to receive offers on WhatsApp” once they have said yes.</Notice>
        )}

        <Card accent="emerald" title="Create an offer">
          <Field label="Start from a template">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {OFFER_TEMPLATES.map((t) => (
                <Chip key={t.label} label={t.label} active={form.title === t.title} onPress={() => setForm((f) => ({ ...f, title: t.title, message: t.message }))} />
              ))}
            </View>
          </Field>
          <Field label="Offer title (for your records)">
            <Input value={form.title} onChangeText={set('title')} maxLength={80} />
          </Field>
          <Field label="Message" hint={`${form.message.length}/900 · {name} = first name, {shop} = shop name, {valid_till} = date`}>
            <Input value={form.message} onChangeText={set('message')} multiline maxLength={900} style={{ minHeight: 110 }} />
          </Field>
          <Row style={{ marginTop: -6, marginBottom: 14 }}>
            {['{name}', '{shop}', '{valid_till}'].map((t) => (
              <Chip key={t} label={`+ ${t}`} onPress={() => insert(t)} tone="sky" />
            ))}
          </Row>
          <Field label="Valid till" error={validDate ? undefined : 'Use YYYY-MM-DD'}>
            <Input value={form.validTill} onChangeText={set('validTill')} placeholder="YYYY-MM-DD (optional)" keyboardType="numbers-and-punctuation" />
          </Field>
          <Row style={{ marginTop: -6, marginBottom: 14, flexWrap: 'wrap' }}>
            {VALIDITY.map((d) => (
              <Chip key={d} label={`${d} days`} active={form.validTill === inDays(d)} onPress={() => set('validTill')(inDays(d))} tone="amber" />
            ))}
          </Row>
          <Field label="Send to">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {Object.entries(AUDIENCE_LABELS).map(([v, l]) => (
                <Chip key={v} label={l} active={form.audience === v} onPress={() => set('audience')(v)} tone="violet" />
              ))}
            </View>
          </Field>
          {form.audience === 'top' && (
            <Field label="Spent at least (₹)">
              <Input value={form.minSpent} onChangeText={(v) => set('minSpent')(v.replace(/\D/g, ''))} keyboardType="number-pad" />
            </Field>
          )}
          {form.audience === 'inactive' && (
            <Field label="No visit for (days)">
              <Input value={form.inactiveDays} onChangeText={(v) => set('inactiveDays')(v.replace(/\D/g, ''))} keyboardType="number-pad" />
            </Field>
          )}
          {form.audience === 'loyal' && (
            <Field label="Loyalty points at least">
              <Input value={form.minPoints} onChangeText={(v) => set('minPoints')(v.replace(/\D/g, ''))} keyboardType="number-pad" />
            </Field>
          )}
        </Card>

        <Card accent="sky" title="Preview" action={<Muted>as {sampleName.split(' ')[0]} sees it</Muted>}>
          <WhatsAppPreview text={preview} />
        </Card>

        <Card accent="violet" title="Recipients">
          <Text style={{ fontSize: 28, fontWeight: '800', color: colors.text }}>{audience ? number(audience.count) : '—'}</Text>
          <Muted>opted-in customers match</Muted>
          {audience?.sample?.slice(0, 5).map((c) => (
            <Row key={c._id} style={{ justifyContent: 'space-between', marginTop: 6 }}>
              <Text style={{ color: colors.text }}>{c.name}</Text>
              <Muted>{money(c.totalSpent)}</Muted>
            </Row>
          ))}
          {audience?.count > 5 && <Muted style={{ marginTop: 4 }}>and {number(audience.count - 5)} more</Muted>}
          <Button title={`Prepare offer for ${audience ? number(audience.count) : 0}`} icon="send" variant="brand" style={{ marginTop: 14 }} loading={busy} disabled={!audience?.count} onPress={create} />
        </Card>

        <Card accent="amber" title="Past offers" bodyStyle={{ paddingHorizontal: 0 }}>
          {error && !campaigns ? (
            <ErrorState message={error} onRetry={reload} />
          ) : loading && !campaigns ? (
            <Loading />
          ) : !campaigns?.length ? (
            <EmptyState icon="chatbubbles-outline" title="No offers yet" text="Offers you prepare appear here." />
          ) : (
            campaigns.map((c) => (
              <ListRow
                key={c._id}
                onPress={() => router.push(`/offer/${c._id}`)}
                title={c.title}
                subtitle={`${AUDIENCE_LABELS[c.audience]}\nCreated ${date(c.createdAt)}${c.validTill ? ` · valid till ${date(c.validTill)}` : ''}`}
                right={
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Text style={{ fontWeight: '700', color: colors.text }}>
                      {number(c.sent)} / {number(c.total)}
                    </Text>
                    {c.sent === c.total ? <Badge color="green">Done</Badge> : c.failed > 0 ? <Badge color="red">{c.failed} failed</Badge> : <Badge color="amber">{number(c.total - c.sent)} to send</Badge>}
                  </View>
                }
              />
            ))
          )}
        </Card>
      </Screen>
    </KeyboardView>
  );
}
