import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, CheckCircle2, ExternalLink, RotateCcw, Send, Trash2, Zap } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { errorMessage } from '../api/client';
import { useApi } from '../hooks';
import { Badge, Button, Card, ConfirmDialog, ErrorState, IconButton, Loading, PageHeader, Segmented, cx } from '../components/ui';
import { date, dateTime, number } from '../utils/format';
import { AUDIENCE_LABELS } from '../utils/whatsapp';
import { WhatsAppPreview } from './Offers';

const STATUS = {
  pending: { color: 'gray', label: 'Not sent' },
  opened: { color: 'amber', label: 'Opened in WhatsApp' },
  sent: { color: 'green', label: 'Sent' },
  failed: { color: 'red', label: 'Failed' },
};

export default function OfferDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: offer, raw, loading, error, reload, setData } = useApi(`/offers/${id}`);
  const [filter, setFilter] = useState('todo');
  const [auto, setAuto] = useState(null); // { sent, failed } while automatic sending runs
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [sendingId, setSendingId] = useState(null);
  const apiEnabled = raw?.apiEnabled;

  const recipients = useMemo(() => {
    const list = offer?.recipients || [];
    if (filter === 'todo') return list.filter((r) => r.status !== 'sent');
    if (filter === 'sent') return list.filter((r) => r.status === 'sent');
    return list;
  }, [offer, filter]);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !offer) return <Loading />;
  if (!offer) return null;

  const total = offer.recipients.length;
  const sentCount = offer.recipients.filter((r) => r.status === 'sent').length;
  const pct = total ? Math.round((sentCount / total) * 100) : 0;
  const nextUp = offer.recipients.find((r) => r.status === 'pending' || r.status === 'opened');

  const patch = (rid, changes) =>
    setData((o) => ({ ...o, recipients: o.recipients.map((r) => (r._id === rid ? { ...r, ...changes } : r)) }));

  const mark = async (r, status) => {
    const prev = r.status;
    patch(r._id, { status });
    try {
      await api.post(`/offers/${id}/recipients/${r._id}`, { status });
    } catch (err) {
      patch(r._id, { status: prev });
      toast.error(errorMessage(err));
    }
  };

  // Opens WhatsApp with the message ready; the admin presses Send there, then marks it sent here.
  const open = (r) => {
    window.open(r.link, '_blank', 'noopener');
    if (r.status === 'pending') mark(r, 'opened');
  };

  // Sends one customer's offer through the WhatsApp API (Twilio) without leaving the app.
  const sendOne = async (r) => {
    setSendingId(r._id);
    try {
      const { data } = await api.post(`/offers/${id}/send-api`, { recipientId: r._id });
      if (data.data.sent) toast.success(`Offer sent to ${r.name}`);
      else toast.error(data.data.errors?.[0]?.error || `Could not send to ${r.name}`, { duration: 8000 });
    } catch (err) {
      toast.error(errorMessage(err));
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
        const { data } = await api.post(`/offers/${id}/send-api`, { retryFailed: retryFailed && guard === 0 });
        totals = { sent: totals.sent + data.data.sent, failed: totals.failed + data.data.failed };
        setAuto(totals);
        if (!data.data.remaining || data.data.sent + data.data.failed === 0) break;
      }
      toast.success(`Sent ${number(totals.sent)}${totals.failed ? `, ${number(totals.failed)} failed` : ''}`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setAuto(null);
      reload();
    }
  };

  const remove = async () => {
    await api.delete(`/offers/${id}`);
    toast.success('Offer deleted');
    navigate('/offers');
  };

  const failedCount = offer.recipients.filter((r) => r.status === 'failed').length;

  return (
    <div className="space-y-5">
      <PageHeader
        title={offer.title}
        subtitle={`${AUDIENCE_LABELS[offer.audience]} · created ${dateTime(offer.createdAt)}${offer.validTill ? ` · valid till ${date(offer.validTill)}` : ''}`}
        actions={
          <>
            <Button variant="outline" icon={ArrowLeft} onClick={() => navigate('/offers')}>
              All offers
            </Button>
            <Button variant="danger-outline" icon={Trash2} onClick={() => setConfirmDelete(true)}>
              Delete
            </Button>
          </>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <Card accent="emerald" title="Send progress">
          <div className="flex items-end justify-between gap-3">
            <p className="num text-3xl font-semibold text-ink-900">
              {number(sentCount)} <span className="text-lg text-ink-400">/ {number(total)} sent</span>
            </p>
            <p className="num text-sm font-medium text-emerald-700">{pct}%</p>
          </div>
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-ink-100">
            <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-green-600 transition-all" style={{ width: `${pct}%` }} />
          </div>
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            {Object.entries(offer.counts).map(([k, v]) => v > 0 && <Badge key={k} color={STATUS[k].color}>{STATUS[k].label}: {number(v)}</Badge>)}
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            {nextUp && (
              <Button
                variant="brand"
                icon={Send}
                className="!bg-emerald-600 hover:!bg-emerald-700"
                onClick={() => (apiEnabled ? sendOne(nextUp) : open(nextUp))}
                loading={sendingId === nextUp._id}
                disabled={!!auto || !!sendingId}
              >
                Send next: {nextUp.name.split(' ')[0]}
              </Button>
            )}
            {apiEnabled && nextUp && (
              <Button variant="primary" icon={Zap} loading={!!auto} disabled={!!sendingId} onClick={() => sendAll(false)}>
                {auto ? `Sending… ${number(auto.sent + auto.failed)}` : `Send all automatically${raw?.provider === 'twilio' ? ' (Twilio)' : ''}`}
              </Button>
            )}
            {apiEnabled && failedCount > 0 && !auto && (
              <Button variant="outline" icon={RotateCcw} onClick={() => sendAll(true)}>
                Retry {number(failedCount)} failed
              </Button>
            )}
          </div>
          {apiEnabled && nextUp && (
            <p className="mt-3 text-xs text-ink-500">
              Messages are sent directly from the app through {raw?.provider === 'twilio' ? 'Twilio' : 'the WhatsApp API'}. WhatsApp does not open. If sending fails, the reason is shown next to the customer.
            </p>
          )}
          {!apiEnabled && nextUp && (
            <p className="mt-3 text-xs text-ink-500">
              Each click opens WhatsApp with the message ready: press <b>Send</b> there, then tick ✓ here. Automatic sending turns on once the WhatsApp Business API is connected (see README).
            </p>
          )}
          {!nextUp && (
            <p className="mt-4 flex items-center gap-2 text-sm font-medium text-emerald-700">
              <CheckCircle2 className="size-4" /> {failedCount ? 'Everyone else has been sent this offer.' : 'Everyone has been sent this offer.'}
            </p>
          )}
        </Card>

        <Card accent="sky" title="Message">
          <WhatsAppPreview text={offer.recipients[0]?.text || offer.message} />
        </Card>
      </div>

      <Card
        accent="violet"
        title="Customers"
        bodyClass="p-3 sm:p-5"
        action={
          <Segmented
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'todo', label: `To send (${number(total - sentCount)})` },
              { value: 'sent', label: `Sent (${number(sentCount)})` },
              { value: 'all', label: 'All' },
            ]}
          />
        }
      >
        {!recipients.length ? (
          <p className="py-8 text-center text-sm text-ink-400">{filter === 'todo' ? 'Nothing left to send 🎉' : 'No customers here yet.'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr className="[&>th]:bg-violet-200 [&>th]:text-violet-950">
                  <th>Customer</th>
                  <th>Mobile</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {recipients.map((r) => (
                  <tr key={r._id} className="even:[&>td]:!bg-violet-50/70">
                    <td className="font-medium text-ink-900">
                      {r.customer ? <Link to={`/customers/${r.customer}`} className="hover:text-brand-700">{r.name}</Link> : r.name}
                    </td>
                    <td className="num text-ink-600">{r.mobile}</td>
                    <td>
                      <Badge color={STATUS[r.status].color}>{STATUS[r.status].label}</Badge>
                      {r.sentAt && <span className="ml-2 text-xs text-ink-400">{dateTime(r.sentAt)}{r.channel === 'api' ? ` · auto${r.deliveryStatus && r.status === 'sent' ? ` · ${r.deliveryStatus}` : ''}` : ''}</span>}
                      {r.error && <p className="mt-1 max-w-sm truncate text-xs text-red-600" title={r.error}>{r.error}</p>}
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        {apiEnabled && r.status !== 'sent' ? (
                          <>
                            <Button size="sm" variant="outline" icon={Send} className="!border-emerald-300 !text-emerald-700 hover:!bg-emerald-50" loading={sendingId === r._id} disabled={!!auto || (!!sendingId && sendingId !== r._id)} onClick={() => sendOne(r)}>
                              {r.status === 'failed' ? 'Retry' : 'Send'}
                            </Button>
                            <IconButton icon={ExternalLink} label="Send manually in WhatsApp instead" onClick={() => open(r)} />
                          </>
                        ) : (
                          <Button size="sm" variant="outline" icon={ExternalLink} className={cx(r.status !== 'sent' && '!border-emerald-300 !text-emerald-700 hover:!bg-emerald-50')} onClick={() => open(r)}>
                            {r.status === 'sent' ? 'Open again' : 'Open WhatsApp'}
                          </Button>
                        )}
                        {r.status !== 'sent' ? (
                          <IconButton icon={Check} label="Mark as sent" className="text-emerald-600 hover:bg-emerald-50" onClick={() => mark(r, 'sent')} />
                        ) : (
                          <IconButton icon={RotateCcw} label="Mark as not sent" onClick={() => mark(r, 'pending')} />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={remove}
        title="Delete this offer?"
        message="The offer and its send history are removed. Messages already sent on WhatsApp are not affected."
        confirmLabel="Delete offer"
      />
    </div>
  );
}
