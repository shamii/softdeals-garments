import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { compactMoney, money, number } from '../utils/format';

// One series, one hue (brand-500). Recessive horizontal grid, no dual axes.
const BRAND = '#6b6fc0';
const AXIS = { fontSize: 12, fill: '#737b94' };

function ChartTooltip({ active, payload, label, labelFormat }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-xl border border-ink-100 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="font-medium text-ink-500">{labelFormat ? labelFormat(label) : label}</p>
      <p className="num mt-1 text-sm font-semibold text-ink-900">{money(p.revenue)}</p>
      {p.count !== undefined && <p className="text-ink-400">{number(p.count)} bills</p>}
      {p.invoices !== undefined && <p className="text-ink-400">{number(p.invoices)} bills</p>}
    </div>
  );
}

export function RevenueArea({ data, xKey = 'date', tickFormat, labelFormat, height = 260, color = BRAND }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.3} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="#eef0f4" />
        <XAxis dataKey={xKey} tickFormatter={tickFormat} tick={AXIS} axisLine={false} tickLine={false} minTickGap={16} />
        <YAxis tickFormatter={compactMoney} tick={AXIS} axisLine={false} tickLine={false} width={56} />
        <Tooltip content={<ChartTooltip labelFormat={labelFormat || tickFormat} />} cursor={{ stroke: '#a3a9bd', strokeDasharray: '4 4' }} />
        <Area type="monotone" dataKey="revenue" stroke={color} strokeWidth={2.5} fill="url(#revFill)" dot={false} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2, fill: color }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function RevenueBars({ data, xKey = 'period', tickFormat, labelFormat, height = 280 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="25%">
        <CartesianGrid vertical={false} stroke="#eef0f4" />
        <XAxis dataKey={xKey} tickFormatter={tickFormat} tick={AXIS} axisLine={false} tickLine={false} minTickGap={8} />
        <YAxis tickFormatter={compactMoney} tick={AXIS} axisLine={false} tickLine={false} width={56} />
        <Tooltip content={<ChartTooltip labelFormat={labelFormat || tickFormat} />} cursor={{ fill: '#f1f1fb' }} />
        <Bar dataKey="revenue" fill={BRAND} radius={[4, 4, 0, 0]} maxBarSize={36} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Horizontal share bars (instead of a pie) for small categorical breakdowns. */
const SHARE_COLORS = ['bg-gradient-to-r from-sky-400 to-blue-500', 'bg-gradient-to-r from-pink-400 to-rose-500', 'bg-gradient-to-r from-emerald-400 to-green-500', 'bg-gradient-to-r from-amber-400 to-orange-500', 'bg-gradient-to-r from-violet-400 to-purple-500'];
export function ShareBars({ rows, labelKey = '_id', valueKey = 'amount', format = money, labels = {}, colorful = false }) {
  const total = rows.reduce((s, r) => s + (r[valueKey] || 0), 0) || 1;
  return (
    <ul className="space-y-3">
      {rows.map((r, i) => {
        const pct = ((r[valueKey] || 0) / total) * 100;
        return (
          <li key={r[labelKey]} title={`${labels[r[labelKey]] || r[labelKey]}: ${format(r[valueKey])} (${pct.toFixed(1)}%)`}>
            <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
              <span className="text-ink-600">{labels[r[labelKey]] || r[labelKey]}</span>
              <span className="num font-medium text-ink-900">
                {format(r[valueKey])} <span className="text-xs font-normal text-ink-400">· {pct.toFixed(0)}%</span>
              </span>
            </div>
            <div className="h-2 rounded-full bg-ink-50">
              <div className={`h-2 rounded-full ${colorful ? SHARE_COLORS[i % SHARE_COLORS.length] : 'bg-brand-500'}`} style={{ width: `${Math.max(pct, 1.5)}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
