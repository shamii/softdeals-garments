import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Info, Megaphone, MessageCircle, Send, Users, Zap } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { errorMessage } from '../api/client';
import { useApi, useDebounce } from '../hooks';
import { useAuth } from '../context/AuthContext';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Loading, PageHeader, Select, Textarea, cx } from '../components/ui';
import { date, isoDate, money, number } from '../utils/format';
import { AUDIENCE_LABELS, OFFER_TEMPLATES, renderOffer } from '../utils/whatsapp';

const inDays = (n) => isoDate(new Date(Date.now() + n * 86400000));
const initialForm = () => ({ title: OFFER_TEMPLATES[0].title, message: OFFER_TEMPLATES[0].message, validTill: inDays(7), audience: 'all', minSpent: 5000, inactiveDays: 30, minPoints: 100 });

/** WhatsApp-style chat bubble preview. */
export function WhatsAppPreview({ text }) {
  return (
    <div className="rounded-2xl bg-[#efeae2] p-4">
      <div className="ml-auto max-w-[92%] rounded-xl rounded-tr-sm bg-[#d9fdd3] px-3 py-2 text-sm whitespace-pre-wrap text-[#111b21] shadow-sm">
        {text || <span className="text-ink-400">Your message preview appears here</span>}
        <p className="mt-1 text-right text-[10px] text-[#667781]">{new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} ✓✓</p>
      </div>
    </div>
  );
}

export default function Offers() {
  const navigate = useNavigate();
  const { settings } = useAuth();
  const { data: config } = useApi('/offers/config');
  const { data: campaigns, loading, error, reload } = useApi('/offers');
  const [form, setForm] = useState(initialForm);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const audienceParams = useMemo(
    () => ({ audience: form.audience, ...(form.audience === 'top' && { minSpent: form.minSpent }), ...(form.audience === 'inactive' && { inactiveDays: form.inactiveDays }), ...(form.audience === 'loyal' && { minPoints: form.minPoints }) }),
    [form.audience, form.minSpent, form.inactiveDays, form.minPoints]
  );
  const debouncedAudience = useDebounce(audienceParams, 300);
  const { data: audience } = useApi('/offers/audience', debouncedAudience);

  const sampleName = audience?.sample?.[0]?.name || 'Priya';
  const preview = renderOffer(form.message, { name: sampleName, shop: settings?.shopName, validTill: form.validTill });

  const insert = (token) => setForm((f) => ({ ...f, message: `${f.message}${f.message.endsWith(' ') || !f.message ? '' : ' '}${token}` }));

  const create = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.post('/offers', { title: form.title, message: form.message, validTill: form.validTill || undefined, ...audienceParams });
      toast.success(res.data.message);
      navigate(`/offers/${res.data.data._id}`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="WhatsApp offers" subtitle="Send offers and discounts to customers who agreed to receive them" />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-100 via-emerald-50 to-white p-4">
          <span className="grid size-10 place-items-center rounded-full bg-gradient-to-br from-emerald-500 to-green-600 text-white shadow-md"><Users className="size-5" /></span>
          <div>
            <p className="text-sm font-semibold text-emerald-700">Opted-in customers</p>
            <p className="num text-xl font-semibold text-ink-900">{config ? `${number(config.optedIn)} of ${number(config.totalCustomers)}` : '—'}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-100 via-sky-50 to-white p-4">
          <span className="grid size-10 place-items-center rounded-full bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-md"><Megaphone className="size-5" /></span>
          <div>
            <p className="text-sm font-semibold text-sky-700">Offers created</p>
            <p className="num text-xl font-semibold text-ink-900">{campaigns ? number(campaigns.length) : '—'}</p>
          </div>
        </div>
        <div className={cx('flex items-center gap-3 rounded-2xl border p-4 bg-gradient-to-br', config?.apiEnabled ? 'border-violet-200 from-violet-100 via-violet-50 to-white' : 'border-amber-200 from-amber-100 via-amber-50 to-white')}>
          <span className={cx('grid size-10 place-items-center rounded-full bg-gradient-to-br text-white shadow-md', config?.apiEnabled ? 'from-violet-500 to-purple-600' : 'from-amber-400 to-orange-500')}><Zap className="size-5" /></span>
          <div>
            <p className={cx('text-sm font-semibold', config?.apiEnabled ? 'text-violet-700' : 'text-amber-700')}>Automatic sending</p>
            <p className="text-sm text-ink-700">{config?.apiEnabled ? `On: ${config.provider === 'twilio' ? 'Twilio' : 'WhatsApp Cloud API'} connected` : 'Off: click-to-send is used'}</p>
          </div>
        </div>
      </div>

      {config && config.optedIn === 0 && (
        <div className="flex gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm">
          <Info className="mt-0.5 size-5 shrink-0 text-amber-500" />
          <p className="text-ink-700">
            No customers have agreed to WhatsApp offers yet. On the <Link to="/customers" className="font-medium text-brand-700 hover:underline">Customers</Link> page, edit a customer and tick <b>“Agreed to receive offers on WhatsApp”</b> once they have said yes.
          </p>
        </div>
      )}

      <form onSubmit={create} className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <Card accent="emerald" title="Create an offer">
          <div className="space-y-4">
            <div>
              <p className="label">Start from a template</p>
              <div className="flex flex-wrap gap-2">
                {OFFER_TEMPLATES.map((t) => (
                  <button key={t.label} type="button" onClick={() => setForm({ ...form, title: t.title, message: t.message })} className={cx('rounded-full border px-3 py-1.5 text-xs font-medium transition', form.title === t.title ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-ink-200 text-ink-600 hover:bg-ink-50')}>
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
              <Field label="Offer title (for your records)">
                <Input value={form.title} onChange={set('title')} placeholder="e.g. Diwali Sale" maxLength={80} required />
              </Field>
              <Field label="Valid till">
                <Input type="date" value={form.validTill} min={isoDate()} onChange={set('validTill')} />
              </Field>
            </div>
            <Field label="Message" hint={`${form.message.length}/900 · {name} becomes the customer's first name, {shop} your shop name, {valid_till} the date`}>
              <Textarea value={form.message} onChange={set('message')} rows={5} maxLength={900} className="min-h-32" required />
            </Field>
            <div className="-mt-2 flex flex-wrap gap-2">
              {['{name}', '{shop}', '{valid_till}'].map((t) => (
                <button key={t} type="button" onClick={() => insert(t)} className="rounded-md bg-ink-100 px-2 py-1 font-mono text-xs text-ink-600 hover:bg-ink-200">
                  + {t}
                </button>
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
              <Field label="Send to">
                <Select value={form.audience} onChange={set('audience')}>
                  {Object.entries(AUDIENCE_LABELS).map(([v, l]) => (
                    <option key={v} value={v}>{l}</option>
                  ))}
                </Select>
              </Field>
              {form.audience === 'top' && (
                <Field label="Spent at least (₹)">
                  <Input type="number" min="0" value={form.minSpent} onChange={set('minSpent')} />
                </Field>
              )}
              {form.audience === 'inactive' && (
                <Field label="No visit for (days)">
                  <Input type="number" min="1" value={form.inactiveDays} onChange={set('inactiveDays')} />
                </Field>
              )}
              {form.audience === 'loyal' && (
                <Field label="Loyalty points at least">
                  <Input type="number" min="0" value={form.minPoints} onChange={set('minPoints')} />
                </Field>
              )}
            </div>
          </div>
        </Card>

        <div className="space-y-4">
          <Card accent="sky" title="Preview" action={<span className="text-xs text-ink-400">as {sampleName.split(' ')[0]} sees it</span>}>
            <WhatsAppPreview text={preview} />
          </Card>
          <Card accent="violet" title="Recipients">
            <p className="num text-3xl font-semibold text-ink-900">{audience ? number(audience.count) : '—'}</p>
            <p className="text-sm text-ink-500">opted-in customers match</p>
            {audience?.sample?.length > 0 && (
              <ul className="mt-3 space-y-1 text-sm">
                {audience.sample.slice(0, 5).map((c) => (
                  <li key={c._id} className="flex justify-between text-ink-600">
                    <span>{c.name}</span>
                    <span className="num text-ink-400">{money(c.totalSpent)}</span>
                  </li>
                ))}
                {audience.count > 5 && <li className="text-xs text-ink-400">and {number(audience.count - 5)} more</li>}
              </ul>
            )}
            <Button type="submit" variant="brand" icon={Send} className="mt-4 w-full" loading={busy} disabled={!audience?.count}>
              Prepare offer for {audience ? number(audience.count) : 0}
            </Button>
          </Card>
        </div>
      </form>

      <Card accent="amber" title="Past offers" bodyClass="p-3 sm:p-5">
        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : loading && !campaigns ? (
          <Loading />
        ) : !campaigns?.length ? (
          <EmptyState icon={MessageCircle} title="No offers yet" text="Offers you prepare appear here, with how many customers received each one." />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr className="[&>th]:bg-amber-200 [&>th]:text-amber-950">
                  <th>Offer</th>
                  <th>Created</th>
                  <th>Valid till</th>
                  <th>Audience</th>
                  <th className="text-right">Sent</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((c) => (
                  <tr key={c._id} className="cursor-pointer even:[&>td]:!bg-amber-50/70 hover:[&>td]:!bg-amber-100/70" onClick={() => navigate(`/offers/${c._id}`)}>
                    <td className="font-medium text-ink-900">{c.title}</td>
                    <td className="text-ink-500">{date(c.createdAt)}</td>
                    <td className="text-ink-500">{date(c.validTill)}</td>
                    <td className="text-ink-600">{AUDIENCE_LABELS[c.audience]}</td>
                    <td className="num text-right">
                      {number(c.sent)} / {number(c.total)}
                    </td>
                    <td>
                      {c.sent === c.total ? (
                        <Badge color="green"><CheckCircle2 className="size-3" /> Done</Badge>
                      ) : c.failed > 0 ? (
                        <Badge color="red">{c.failed} failed</Badge>
                      ) : (
                        <Badge color="amber">{number(c.total - c.sent)} to send</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
