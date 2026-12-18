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
  amazon: '#482513',
  flipkart: '#B88952',
  croma: '#754321',
  blinkit: '#9C6B3B',
  zepto: '#D9B98C',
  instamart: '#5C4033',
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
    { label: '1M', value: 30 },
    { label: '3M', value: 90 },
    { label: '6M', value: 180 },
    { label: '1Y', value: 365 },
    { label: 'ALL', value: undefined },
  ]

  return (
    <div className="rounded-2xl border border-line bg-panel p-5 shadow-[0_8px_24px_rgba(72,37,19,0.07)]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-paper">Price history graph</h3>
          <p className="text-xs text-muted">
            Real timestamped SQLite observations plus verified external price-history points ({points.length} data point(s)).
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-line bg-canvas p-1">
          {periods.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => onSelectDays(p.value)}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                selectedDays === p.value
                  ? 'bg-espresso text-cream shadow-sm'
                  : 'text-copy hover:text-coffee'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Buyhatke Price Graph Summary Strip */}
      <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-xl border border-sage-line bg-sage-soft px-3.5 py-2.5">
          <div className="text-[11px] font-semibold text-sage">Lowest Price</div>
          <div className="text-base font-extrabold text-sage">{formatINR(lowestPrice)}</div>
        </div>
        <div className="rounded-xl border border-line bg-inset px-3.5 py-2.5">
          <div className="text-[11px] font-semibold text-muted">Average Price</div>
          <div className="text-base font-extrabold text-paper">{formatINR(averagePrice)}</div>
        </div>
        <div className="rounded-xl border border-champagne bg-[#F5E6D3] px-3.5 py-2.5">
          <div className="text-[11px] font-semibold text-coffee">Highest Price</div>
          <div className="text-base font-extrabold text-espresso">{formatINR(highestPrice)}</div>
        </div>
        <div className="rounded-xl border border-honey bg-canvas px-3.5 py-2.5">
          <div className="text-[11px] font-semibold text-honey">Current Best</div>
          <div className="text-base font-extrabold text-espresso">{formatINR(currentPrice)}</div>
        </div>
      </div>

      {chartData.length === 0 ? (
        <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-line bg-canvas px-6 text-center">
          <p className="text-sm font-medium text-copy">
            No historical observations stored for this time period.
          </p>
          <p className="mt-1 text-xs text-muted">
            PriceLens never invents or extrapolates missing historical points. Record observations or configure
            active APIs to accumulate real price history.
          </p>
        </div>
      ) : (
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#D8C2A8" />
              <XAxis dataKey="dateLabel" tick={{ fontSize: 12, fill: '#482513', fontWeight: 500 }} />
              <YAxis
                tickFormatter={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
                tick={{ fontSize: 12, fill: '#482513', fontWeight: 500 }}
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
                  borderColor: '#D8C2A8',
                  backgroundColor: '#FFF9F0',
                  color: '#302017',
                  boxShadow: '0 10px 24px rgba(72, 37, 19, 0.12)',
                }}
              />
              <Legend wrapperStyle={{ color: '#302017', fontSize: '12px', fontWeight: 600 }} />
              {lowestPrice !== null && (
                <ReferenceLine
                  y={lowestPrice}
                  stroke="#2E6F40"
                  strokeDasharray="4 4"
                  label={{
                    value: `Lowest ${formatINR(lowestPrice)}`,
                    position: 'insideBottomLeft',
                    fill: '#2E6F40',
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                />
              )}
              {currentPrice !== null && (
                <ReferenceLine
                  y={currentPrice}
                  stroke="#482513"
                  strokeDasharray="2 2"
                  label={{
                    value: `Current ${formatINR(currentPrice)}`,
                    position: 'insideTopRight',
                    fill: '#482513',
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                />
              )}
              {retailers.map((ret) => (
                <Line
                  key={ret}
                  type="monotone"
                  dataKey={ret}
                  name={ret}
                  stroke={RETAILER_COLORS[ret] || '#482513'}
                  strokeWidth={2.75}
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
