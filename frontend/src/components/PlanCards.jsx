import { Check, Crown, Tag } from 'lucide-react';
import { cx } from './ui';

export const PLANS = [
  { id: 'monthly', name: 'Monthly', months: 1, price: 499, note: 'Billed every month' },
  { id: 'quarterly', name: 'Quarterly', months: 3, price: 1299, note: 'Save 13%', popular: true },
  { id: 'yearly', name: 'Yearly', months: 12, price: 4999, note: 'Save 17%' },
];

export const FEATURES = ['Unlimited products & bills', 'POS billing, A4 & thermal invoices', 'Live stock with low-stock alerts', 'Customers, loyalty & WhatsApp offers', 'Sales reports & dashboard', 'Web + mobile app access'];

const inr = (n) => `₹${n.toLocaleString('en-IN')}`;
const perMonth = (p) => Math.round(p.price / p.months);

/**
 * Three selectable plan cards. `action(plan)` renders an optional button inside each card.
 * `plans`: prices for this shop from the server (with offer discounts); defaults to list prices.
 */
export default function PlanCards({ value, onChange, action, current, plans = PLANS }) {
  return (
    <div className="grid gap-4 md:grid-cols-3" role="radiogroup" aria-label="Subscription plan">
      {plans.map((p) => {
        const selected = value === p.id;
        return (
          <div
            role="radio"
            aria-checked={selected}
            tabIndex={0}
            key={p.id}
            onClick={() => onChange?.(p.id)}
            onKeyDown={(e) => {
              if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                onChange?.(p.id);
              }
            }}
            className={cx(
              'relative flex cursor-pointer flex-col rounded-2xl border-2 bg-white p-5 text-left transition outline-none focus-visible:ring-4 focus-visible:ring-blue-100',
              selected ? 'border-blue-600 shadow-lg shadow-blue-500/15' : 'border-ink-100 hover:border-blue-200 hover:shadow-md'
            )}
          >
            {p.popular && (
              <span className="absolute -top-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-gradient-to-r from-blue-600 to-violet-600 px-3 py-1 text-[11px] font-bold tracking-wide text-white">
                <Crown className="size-3" /> MOST POPULAR
              </span>
            )}
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold tracking-wide text-ink-500 uppercase">{p.name}</p>
              <span className={cx('grid size-5 place-items-center rounded-full border-2', selected ? 'border-blue-600 bg-blue-600 text-white' : 'border-ink-200')}>{selected && <Check className="size-3" />}</span>
            </div>
            {p.offer && (
              <span className="mt-3 flex w-fit items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-600">
                <Tag className="size-3" /> {p.offer.discountPercent}% OFF · {p.offer.title}
              </span>
            )}
            <p className="mt-3 text-3xl font-extrabold text-ink-900">
              {p.listPrice > p.price && <span className="mr-2 text-lg font-semibold text-ink-300 line-through">{inr(p.listPrice)}</span>}
              {inr(p.price)}
              <span className="text-sm font-medium text-ink-400"> / {p.months === 1 ? 'month' : `${p.months} months`}</span>
            </p>
            <p className="mt-1 text-xs text-ink-500">
              {p.months > 1 ? `${inr(perMonth(p))}/month · ` : ''}
              <span className={cx(p.months > 1 && 'font-semibold text-emerald-600')}>{p.note}</span>
            </p>
            {current === p.id && <span className="mt-3 w-fit rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">Current plan</span>}
            {action && <div className="mt-auto pt-4">{action(p)}</div>}
          </div>
        );
      })}
    </div>
  );
}

export function FeatureList({ className }) {
  return (
    <ul className={cx('grid gap-2 sm:grid-cols-2', className)}>
      {FEATURES.map((f) => (
        <li key={f} className="flex items-center gap-2 text-sm text-ink-600">
          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-600">
            <Check className="size-3" />
          </span>
          {f}
        </li>
      ))}
    </ul>
  );
}
