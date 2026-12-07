import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ChevronLeft, ChevronRight, Loader2, PackageOpen, TrendingDown, TrendingUp, X } from 'lucide-react';

export const cx = (...c) => c.filter(Boolean).join(' ');

const BTN = {
  primary: 'bg-ink-800 text-white hover:bg-ink-900 shadow-sm',
  brand: 'bg-brand-600 text-white hover:bg-brand-700 shadow-sm',
  outline: 'border border-ink-200 bg-white text-ink-700 hover:bg-ink-50',
  ghost: 'text-ink-600 hover:bg-ink-100',
  danger: 'bg-red-600 text-white hover:bg-red-700 shadow-sm',
  'danger-outline': 'border border-red-200 bg-white text-red-600 hover:bg-red-50',
};
const SIZE = { sm: 'h-8 px-3 text-xs gap-1.5', md: 'h-10 px-4 text-sm gap-2', lg: 'h-12 px-5 text-base gap-2' };

export function Button({ variant = 'primary', size = 'md', loading, icon: Icon, className, children, disabled, ...props }) {
  return (
    <button
      className={cx('inline-flex items-center justify-center rounded-xl font-medium whitespace-nowrap transition disabled:cursor-not-allowed disabled:opacity-50', BTN[variant], SIZE[size], className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : Icon && <Icon className="size-4" />}
      {children}
    </button>
  );
}

export function IconButton({ icon: Icon, label, className, ...props }) {
  return (
    <button aria-label={label} title={label} className={cx('inline-grid size-8 place-items-center rounded-lg text-ink-500 transition hover:bg-ink-100 hover:text-ink-800', className)} {...props}>
      <Icon className="size-4" />
    </button>
  );
}

export function Field({ label, error, hint, children, className }) {
  return (
    <label className={cx('block', className)}>
      {label && <span className="label">{label}</span>}
      {children}
      {error ? <span className="mt-1 block text-xs text-red-600">{error}</span> : hint && <span className="mt-1 block text-xs text-ink-400">{hint}</span>}
    </label>
  );
}

export const Input = ({ className, ...p }) => <input className={cx('input', className)} {...p} />;
export const Textarea = ({ className, ...p }) => <textarea className={cx('input min-h-20 resize-y', className)} {...p} />;
export const Select = ({ className, children, ...p }) => (
  <select className={cx('input appearance-none bg-[url("data:image/svg+xml;utf8,<svg xmlns=%27http://www.w3.org/2000/svg%27 width=%2716%27 height=%2716%27 fill=%27none%27 stroke=%27%23737b94%27 stroke-width=%272%27><path d=%27M4 6l4 4 4-4%27/></svg>")] bg-[length:16px] bg-[right_0.75rem_center] bg-no-repeat pr-9', className)} {...p}>
    {children}
  </select>
);

const CARD_ACCENTS = {
  violet: 'border-t-violet-500', sky: 'border-t-sky-500', emerald: 'border-t-emerald-500', pink: 'border-t-pink-500',
  amber: 'border-t-amber-500', red: 'border-t-red-500', teal: 'border-t-teal-500', indigo: 'border-t-indigo-500',
};
const CARD_DOTS = {
  violet: 'bg-violet-500', sky: 'bg-sky-500', emerald: 'bg-emerald-500', pink: 'bg-pink-500',
  amber: 'bg-amber-500', red: 'bg-red-500', teal: 'bg-teal-500', indigo: 'bg-indigo-500',
};
/** accent: optional colour name that adds a coloured top border and title marker. */
export function Card({ title, action, className, bodyClass, accent, children }) {
  return (
    <section className={cx('card', accent && cx('border-t-4', CARD_ACCENTS[accent]), className)}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 px-5 pt-5">
          {typeof title === 'string' ? (
            <h2 className="flex items-center gap-2 text-base font-semibold text-ink-900">
              {accent && <span className={cx('h-4 w-1.5 rounded-full', CARD_DOTS[accent])} />}
              {title}
            </h2>
          ) : (
            title
          )}
          {action}
        </header>
      )}
      <div className={cx('p-5', bodyClass)}>{children}</div>
    </section>
  );
}

const BADGE = {
  green: 'border-emerald-300 bg-emerald-50 text-emerald-700',
  red: 'border-red-300 bg-red-50 text-red-700',
  amber: 'border-amber-300 bg-amber-50 text-amber-700',
  blue: 'border-brand-300 bg-brand-50 text-brand-700',
  gray: 'border-ink-200 bg-ink-50 text-ink-600',
};
export function Badge({ color = 'gray', dot, children, className }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap', BADGE[color], className)}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function StockBadge({ quantity, threshold = 5 }) {
  if (quantity <= 0) return <Badge color="red" dot>Out of stock</Badge>;
  if (quantity <= threshold) return <Badge color="amber" dot>Low · {quantity}</Badge>;
  return <Badge color="green" dot>In stock · {quantity}</Badge>;
}

export function Trend({ value, invert }) {
  if (value === null || value === undefined || !Number.isFinite(value)) return <Badge color="gray">New</Badge>;
  const up = value >= 0;
  const good = invert ? !up : up;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <Badge color={good ? 'green' : 'red'}>
      <Icon className="size-3" />
      {Math.abs(value).toFixed(0)}%
    </Badge>
  );
}

// Each tone is a full colour family: tinted card, coloured border, solid icon.
const STAT_TONES = {
  violet: { card: 'from-violet-100 via-violet-50 to-white border-violet-300 hover:border-violet-300', icon: 'from-violet-500 to-purple-600 shadow-violet-200', label: 'text-violet-700', foot: 'text-violet-500/80', chev: 'text-violet-300' },
  sky: { card: 'from-sky-100 via-sky-50 to-white border-sky-300 hover:border-sky-300', icon: 'from-sky-500 to-blue-600 shadow-sky-200', label: 'text-sky-700', foot: 'text-sky-600/70', chev: 'text-sky-300' },
  emerald: { card: 'from-emerald-100 via-emerald-50 to-white border-emerald-300 hover:border-emerald-300', icon: 'from-emerald-500 to-green-600 shadow-emerald-200', label: 'text-emerald-700', foot: 'text-emerald-600/70', chev: 'text-emerald-300' },
  pink: { card: 'from-pink-100 via-pink-50 to-white border-pink-300 hover:border-pink-300', icon: 'from-pink-500 to-rose-500 shadow-pink-200', label: 'text-pink-700', foot: 'text-pink-500/80', chev: 'text-pink-300' },
  amber: { card: 'from-amber-100 via-amber-50 to-white border-amber-300 hover:border-amber-300', icon: 'from-amber-400 to-orange-500 shadow-amber-200', label: 'text-amber-700', foot: 'text-amber-600/80', chev: 'text-amber-300' },
  red: { card: 'from-red-100 via-red-50 to-white border-red-300 hover:border-red-300', icon: 'from-red-500 to-rose-600 shadow-red-200', label: 'text-red-700', foot: 'text-red-500/80', chev: 'text-red-300' },
  teal: { card: 'from-teal-100 via-teal-50 to-white border-teal-300 hover:border-teal-300', icon: 'from-teal-500 to-cyan-600 shadow-teal-200', label: 'text-teal-700', foot: 'text-teal-600/70', chev: 'text-teal-300' },
  indigo: { card: 'from-indigo-100 via-indigo-50 to-white border-indigo-300 hover:border-indigo-300', icon: 'from-indigo-500 to-blue-700 shadow-indigo-200', label: 'text-indigo-700', foot: 'text-indigo-500/80', chev: 'text-indigo-300' },
};
// Older tone names used across the app.
STAT_TONES.brand = STAT_TONES.indigo;
STAT_TONES.green = STAT_TONES.emerald;
STAT_TONES.ink = STAT_TONES.sky;

export function StatCard({ icon: Icon, tone = 'brand', label, value, trend, trendInvert, footnote, onClick }) {
  const t = STAT_TONES[tone] || STAT_TONES.brand;
  return (
    <div
      className={cx('rounded-2xl border bg-gradient-to-br p-4 transition sm:p-5', t.card, onClick && 'cursor-pointer hover:-translate-y-0.5 hover:shadow-md')}
      onClick={onClick}
    >
      <div className="flex items-center gap-2.5">
        <span className={cx('grid size-9 place-items-center rounded-full bg-gradient-to-br text-white shadow-md', t.icon)}>
          <Icon className="size-4.5" />
        </span>
        <span className={cx('text-sm font-semibold', t.label)}>{label}</span>
        {onClick && <ChevronRight className={cx('ml-auto size-4', t.chev)} />}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2.5">
        <span className="num text-2xl font-semibold tracking-tight text-ink-900">{value}</span>
        {trend !== undefined && <Trend value={trend} invert={trendInvert} />}
      </div>
      {footnote && <p className={cx('mt-2 text-xs font-medium', t.foot)}>{footnote}</p>}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink-900 sm:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-ink-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Spinner({ className }) {
  return <Loader2 className={cx('size-5 animate-spin text-brand-500', className)} />;
}

export function Loading({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-ink-400">
      <Spinner /> {label}
    </div>
  );
}

export function EmptyState({ icon: Icon = PackageOpen, title = 'Nothing here yet', text, action }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-ink-50 text-ink-400">
        <Icon className="size-6" />
      </span>
      <p className="mt-3 font-medium text-ink-800">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-ink-400">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <AlertTriangle className="size-6 text-red-500" />
      <p className="text-sm text-ink-600">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function Pagination({ meta, onPage }) {
  if (!meta || meta.pages <= 1) return null;
  const { page, pages, total, limit } = meta;
  const from = (page - 1) * limit + 1;
  const to = Math.min(total, page * limit);
  return (
    <div className="flex items-center justify-between gap-3 border-t border-ink-100 px-5 py-3 text-sm text-ink-500">
      <span className="num">
        {from}–{to} of {total}
      </span>
      <div className="flex items-center gap-1">
        <IconButton icon={ChevronLeft} label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} className="disabled:opacity-30" />
        <span className="num px-2">
          {page} / {pages}
        </span>
        <IconButton icon={ChevronRight} label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)} className="disabled:opacity-30" />
      </div>
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md' }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' };
  return createPortal(
    <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-ink-900/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div role="dialog" aria-modal="true" className={cx('flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl', widths[size])}>
        <div className="flex items-start justify-between gap-4 border-b border-ink-100 px-5 py-4">
          <div>
            <h3 className="text-base font-semibold text-ink-900">{title}</h3>
            {subtitle && <p className="mt-0.5 text-sm text-ink-500">{subtitle}</p>}
          </div>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-ink-100 px-5 py-3.5">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = 'Confirm', danger = true, requireReason, reasonLabel = 'Reason' }) {
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  useEffect(() => {
    if (open) setReason('');
  }, [open]);
  const go = async () => {
    setBusy(true);
    try {
      await onConfirm(reason.trim());
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onClose={busy ? undefined : onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={go} loading={busy} disabled={requireReason && reason.trim().length < 3}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex gap-3">
        {danger && (
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-red-50 text-red-600">
            <AlertTriangle className="size-5" />
          </span>
        )}
        <div className="text-sm text-ink-600">{message}</div>
      </div>
      {requireReason && (
        <Field label={reasonLabel} className="mt-4">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="At least 3 characters" autoFocus />
        </Field>
      )}
    </Modal>
  );
}

export function Segmented({ value, onChange, options, className }) {
  return (
    <div className={cx('inline-flex rounded-xl border border-ink-100 bg-ink-50 p-1', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cx('rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition', value === o.value ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-500 hover:text-ink-800')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search…', className, ...props }) {
  return (
    <div className={cx('relative', className)}>
      <svg className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input className="input pl-10" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} {...props} />
    </div>
  );
}
