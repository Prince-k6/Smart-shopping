import { ArrowRight, BrainCircuit, Flame, Layers, Sparkles, Tag } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatINR } from '../components/StatusBadge'
import { api, DealsFeedResponse } from '../services/api'

export function HotDealsPage() {
  const [data, setData] = useState<DealsFeedResponse | null>(null)
  const [categories, setCategories] = useState<Array<{ category: string; product_count: number }>>([])
  const [category, setCategory] = useState('')
  const [retailer, setRetailer] = useState('')
  const [multiStoreOnly, setMultiStoreOnly] = useState(false)
  const [minObs, setMinObs] = useState(0)
  const [sortBy, setSortBy] = useState<'score' | 'savings' | 'discount'>('score')
  const [loading, setLoading] = useState(true)

  const loadDeals = useCallback(async () => {
    setLoading(true)
    try {
      const [dealsRes, catsRes] = await Promise.all([
        api.getDeals({
          category: category || undefined,
          retailer: retailer || undefined,
          multi_store_only: multiStoreOnly,
          min_observations: minObs > 0 ? minObs : undefined,
          sort_by: sortBy,
          limit: 36,
        }),
        api.getCategories(),
      ])
      setData(dealsRes)
      setCategories(catsRes)
    } finally {
      setLoading(false)
    }
  }, [category, retailer, multiStoreOnly, minObs, sortBy])

  useEffect(() => {
    loadDeals()
  }, [loadDeals])

  const scoreBadgeClass = (score: number) => {
    if (score >= 75) return 'bg-emerald-600 text-white'
    if (score >= 58) return 'bg-teal-600 text-white'
    if (score >= 42) return 'bg-amber-500 text-white'
    return 'bg-rose-600 text-white'
  }

  return (
    <div className="space-y-6 pb-16">
      {/* Header Banner */}
      <section className="rounded-3xl bg-gradient-to-r from-slate-900 via-emerald-950 to-teal-900 p-6 text-white shadow-md sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/20 px-3 py-1 text-xs font-bold text-orange-200">
              <Flame className="h-3.5 w-3.5 text-orange-400" />
              Verified Hot Deals • 0 API Credits Used
            </div>
            <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">
              Verified Hot Deals & Cross-Store Savings
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-200">
              Every deal below is computed from verified SQLite observations across Amazon, Flipkart, Blinkit, Zepto, and Instamart — filtered for genuine discounts and Deal Scores.
            </p>
          </div>
          {data && (
            <div className="flex gap-3">
              <div className="rounded-2xl bg-white/10 px-4 py-3 text-center backdrop-blur">
                <div className="text-xs text-slate-300">Tracked Deals</div>
                <div className="text-xl font-extrabold">{data.total_deals}</div>
              </div>
              <div className="rounded-2xl bg-emerald-500/20 px-4 py-3 text-center backdrop-blur">
                <div className="text-xs text-emerald-200">Multi-Store Matches</div>
                <div className="text-xl font-extrabold text-emerald-300">{data.multi_store_count}</div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <button
          type="button"
          onClick={() => setMultiStoreOnly((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
            multiStoreOnly
              ? 'border-emerald-600 bg-emerald-600 text-white'
              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          Multi-Store Compared Only
        </button>

        <button
          type="button"
          onClick={() => setMinObs((v) => (v === 5 ? 0 : 5))}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
            minObs >= 5
              ? 'border-indigo-600 bg-indigo-600 text-white'
              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <BrainCircuit className="h-3.5 w-3.5" />
          AI Verdict Ready (5+ obs)
        </button>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Filter deals by category"
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.category} value={c.category}>
              {c.category} ({c.product_count})
            </option>
          ))}
        </select>

        <select
          value={retailer}
          onChange={(e) => setRetailer(e.target.value)}
          aria-label="Filter deals by retailer"
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700"
        >
          <option value="">All Stores</option>
          <option value="amazon">Amazon India</option>
          <option value="flipkart">Flipkart</option>
          <option value="blinkit">Blinkit</option>
          <option value="zepto">Zepto</option>
          <option value="instamart">Swiggy Instamart</option>
          <option value="croma">Croma</option>
        </select>

        <div className="ml-auto flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">Sort:</span>
          {(
            [
              { id: 'score', label: 'Deal Score' },
              { id: 'savings', label: 'Store Savings (₹)' },
              { id: 'discount', label: 'MRP Discount (%)' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSortBy(opt.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                sortBy === opt.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Deals Grid */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-64 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
      ) : !data || data.deals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="text-sm font-semibold text-slate-700">No deals match the current filters.</p>
          <Link to="/search" className="mt-3 inline-block text-xs font-bold text-emerald-700 underline">
            Search or fetch live products →
          </Link>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.deals.map((deal) => (
            <Link
              key={deal.product_id}
              to={`/products/${deal.product_id}`}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-400 hover:shadow-md"
            >
              <div>
                <div className="mb-3 flex items-start justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${scoreBadgeClass(
                      deal.deal_score
                    )}`}
                  >
                    <Sparkles className="h-3 w-3" />
                    {deal.deal_score}/100 • {deal.verdict}
                  </span>
                  {deal.cross_store_savings && deal.cross_store_savings > 0 ? (
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                      Save {formatINR(deal.cross_store_savings)}
                    </span>
                  ) : deal.discount_pct && deal.discount_pct > 0 ? (
                    <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-[11px] font-bold text-orange-800">
                      {deal.discount_pct.toFixed(0)}% OFF MRP
                    </span>
                  ) : null}
                </div>

                <div className="flex gap-3">
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-50 p-1">
                    {deal.image_url ? (
                      <img src={deal.image_url} alt={deal.canonical_name} className="h-full w-full object-contain" />
                    ) : (
                      <Tag className="h-6 w-6 text-slate-300" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="line-clamp-2 text-sm font-bold text-slate-900 group-hover:text-emerald-700">
                      {deal.canonical_name}
                    </h3>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {deal.retailers.map((r) => (
                        <span
                          key={r}
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            r === deal.best_retailer
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {r}
                        </span>
                      ))}
                      {deal.observation_count >= 10 ? (
                        <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-bold text-indigo-800">
                          ML Ready ({deal.observation_count} obs)
                        </span>
                      ) : deal.observation_count >= 5 ? (
                        <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[10px] font-bold text-teal-800">
                          AI Verdict ({deal.observation_count} obs)
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 border-t border-slate-100 pt-3">
                <div className="flex items-baseline justify-between">
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">
                      Best on <span className="font-bold text-slate-800">{deal.best_retailer_display}</span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-xl font-extrabold text-emerald-700">{formatINR(deal.best_price)}</span>
                      {deal.mrp && deal.mrp > deal.best_price && (
                        <span className="text-xs text-slate-400 line-through">{formatINR(deal.mrp)}</span>
                      )}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                    Price Graph <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
