import { useMemo } from 'react'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatINR } from '../components/StatusBadge'
import { HistoryPoint } from '../services/api'

const RETAILER_COLORS: Record<string, string> = {
  amazon: '#f97316',
  flipkart: '#2563eb',
  croma: '#10b981',
  blinkit: '#eab308',
  zepto: '#9333ea',
  instamart: '#ec4899',
}

interface Props {
  points: HistoryPoint[]
  retailers: string[]
  lowestPrice: number | null
  highestPrice?: number | null
  averagePrice?: number | null
  currentPrice: number | null
  selectedDays: number | undefined
  onSelectDays: (days: number | undefined) => void
}

export function PriceHistoryChart({
  points,
  retailers,
  lowestPrice,
  highestPrice,
  averagePrice,
  currentPrice,
  selectedDays,
  onSelectDays,
}: Props) {
  const chartData = useMemo(() => {
    const byTimestamp = new Map<string, Record<string, unknown>>()
    for (const pt of points) {
      const dateLabel = new Date(pt.collected_at).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
      })
      const key = pt.collected_at
      const existing = byTimestamp.get(key) || {
        timestamp: pt.collected_at,
        dateLabel,
        source: pt.source,
      }
      existing[pt.retailer] = pt.price
      byTimestamp.set(key, existing)
    }
    return Array.from(byTimestamp.values())
  }, [points])

  const periods: Array<{ label: string; value: number | undefined }> = [
    { label: '7D', value: 7 },
    { label: '30D', value: 30 },
    { label: '90D', value: 90 },
    { label: 'ALL', value: undefined },
  ]

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">Buyhatke-Style Price History Graph</h3>
          <p className="text-xs text-slate-500">
            Strictly plotted from real timestamped observations stored in SQLite ({points.length} data point(s)).
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
          {periods.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => onSelectDays(p.value)}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                selectedDays === p.value
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Buyhatke Price Graph Summary Strip */}
      <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-xl bg-emerald-50 px-3 py-2">
          <div className="text-[11px] font-semibold text-emerald-700">Lowest Price</div>
          <div className="text-sm font-extrabold text-emerald-900">{formatINR(lowestPrice)}</div>
        </div>
        <div className="rounded-xl bg-slate-50 px-3 py-2">
          <div className="text-[11px] font-semibold text-slate-500">Average Price</div>
          <div className="text-sm font-extrabold text-slate-900">{formatINR(averagePrice)}</div>
        </div>
        <div className="rounded-xl bg-rose-50 px-3 py-2">
          <div className="text-[11px] font-semibold text-rose-700">Highest Price</div>
          <div className="text-sm font-extrabold text-rose-900">{formatINR(highestPrice)}</div>
        </div>
        <div className="rounded-xl bg-blue-50 px-3 py-2">
          <div className="text-[11px] font-semibold text-blue-700">Current Best</div>
          <div className="text-sm font-extrabold text-blue-900">{formatINR(currentPrice)}</div>
        </div>
      </div>

      {chartData.length === 0 ? (
        <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 px-6 text-center">
          <p className="text-sm font-medium text-slate-700">
            No historical observations stored for this time period.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            PriceLens never invents or extrapolates missing historical points. Record observations or configure
            active APIs to accumulate real price history.
          </p>
        </div>
      ) : (
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="dateLabel" tick={{ fontSize: 12, fill: '#64748b' }} />
              <YAxis
                tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
                tick={{ fontSize: 12, fill: '#64748b' }}
                width={80}
                domain={['auto', 'auto']}
              />
              <Tooltip
                formatter={(value: unknown, name: string) => [formatINR(Number(value)), name.toUpperCase()]}
                labelFormatter={(_label, payload) => {
                  const ts = payload?.[0]?.payload?.timestamp
                  return ts ? new Date(ts).toLocaleString('en-IN') : ''
                }}
                contentStyle={{
                  borderRadius: '0.75rem',
                  borderColor: '#e2e8f0',
                  boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                }}
              />
              <Legend />
              {lowestPrice !== null && (
                <ReferenceLine
                  y={lowestPrice}
                  stroke="#059669"
                  strokeDasharray="4 4"
                  label={{
                    value: `Lowest ${formatINR(lowestPrice)}`,
                    position: 'insideBottomLeft',
                    fill: '#059669',
                    fontSize: 11,
                  }}
                />
              )}
              {currentPrice !== null && (
                <ReferenceLine
                  y={currentPrice}
                  stroke="#2563eb"
                  strokeDasharray="2 2"
                  label={{
                    value: `Current ${formatINR(currentPrice)}`,
                    position: 'insideTopRight',
                    fill: '#2563eb',
                    fontSize: 11,
                  }}
                />
              )}
              {retailers.map((ret) => (
                <Line
                  key={ret}
                  type="monotone"
                  dataKey={ret}
                  name={ret}
                  stroke={RETAILER_COLORS[ret] || '#334155'}
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                  activeDot={{ r: 6 }}
                  connectNulls
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}
