import { Shirt } from 'lucide-react';
import { cx } from './ui';

/** Diagonal brand stripes on a light background, behind the sign-in and sign-up pages. */
function Stripes() {
  const bars = [
    'left-[-14%] w-40 from-sky-400/30 to-sky-300/5',
    'left-[2%] w-10 from-blue-500/25 to-blue-400/0',
    'left-[9%] w-24 from-violet-400/20 to-violet-300/0',
    'right-[16%] w-12 from-cyan-400/25 to-cyan-300/0',
    'right-[2%] w-44 from-blue-500/25 to-sky-300/5',
    'right-[-12%] w-20 from-violet-500/25 to-violet-300/0',
  ];
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {bars.map((b) => (
        <span key={b} className={cx('absolute top-[-20%] h-[140%] rotate-[28deg] bg-gradient-to-b', b)} />
      ))}
      <span className="absolute top-[-10%] left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-sky-200/40 blur-3xl" />
    </div>
  );
}

/** Logo, product name and tagline above the card. */
export function Brand() {
  return (
    <div className="flex flex-col items-center text-center">
      <span className="grid size-16 place-items-center rounded-2xl bg-gradient-to-br from-sky-500 via-blue-600 to-violet-600 text-white shadow-lg shadow-blue-500/30 ring-4 ring-white">
        <Shirt className="size-8" />
      </span>
      <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-ink-900">
        Soft <span className="bg-gradient-to-r from-blue-600 to-violet-600 bg-clip-text text-transparent">Deals</span>
      </h1>
      <p className="mt-0.5 text-xs font-bold tracking-[0.35em] text-sky-600">GARMENT SHOP MANAGER</p>
      <p className="mt-2 text-[11px] font-semibold tracking-[0.25em] text-ink-400">BILLING • STOCK • GROWTH</p>
    </div>
  );
}

export default function AuthShell({ children, wide }) {
  return (
    <div className="relative min-h-screen bg-gradient-to-br from-slate-50 via-white to-sky-50">
      <Stripes />
      <div className={cx('relative mx-auto flex min-h-screen flex-col items-center justify-center px-4 py-10', wide ? 'max-w-5xl' : 'max-w-md')}>
        <Brand />
        <div className="mt-8 w-full">{children}</div>
      </div>
    </div>
  );
}
