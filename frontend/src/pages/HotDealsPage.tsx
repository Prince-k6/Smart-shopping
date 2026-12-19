import { ArrowRight, Flame, Layers, RefreshCw, Sparkles, Tag } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { formatINR } from '../components/StatusBadge'
import { api, DealsFeedResponse } from '../services/api'

const LIVE_DEAL_QUERIES: Array<{ query: string; platform: 'amazon' | 'flipkart' }> = [
  { query: 'wireless earbuds', platform: 'amazon' },
  { query: 'smartwatch', platform: 'flipkart' },
  { query: 'smartphone 5g', platform: 'amazon' },
  { query: 'laptop', platform: 'flipkart' },
  { query: 'running shoes', platform: 'amazon' },
]

export function HotDealsPage() {
  const PAGE_SIZE = 15
  const [data, setData] = useState<DealsFeedResponse | null>(null)
  const [categories, setCategories] = useState<Array<{ category: string; product_count: number }>>([])
  const [category, setCategory] = useState('')
  const [retailer, setRetailer] = useState('')
  const [multiStoreOnly, setMultiStoreOnly] = useState(false)
  const [sortBy, setSortBy] = useState<'score' | 'savings' | 'discount'>('score')
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [loading, setLoading] = useState(true)
  const [liveRefreshing, setLiveRefreshing] = useState(false)
  const [liveStep, setLiveStep] = useState(0)
  const [liveStatus, setLiveStatus] = useState<string | null>(null)

  const handleRefreshLiveDeals = async () => {
    const next = LIVE_DEAL_QUERIES[liveStep % LIVE_DEAL_QUERIES.length]
    setLiveRefreshing(true)
    setLiveStatus(null)
    try {
      const res = await api.searchProducts(next.query, undefined, undefined, {
        live: true,
        platforms: [next.platform],
      })
      setLiveStep((s) => s + 1)
      const creditText = res.cache_hit ? '0 credits (cached)' : `${res.credits_spent ?? 0} credit`
      setLiveStatus(`Refreshed "${next.query}" on ${next.platform} · ${creditText}.`)
      await loadDeals()
    } catch {
      setLiveStatus('Could not fetch live deals right now. Showing local catalog deals.')
    } finally {
      setLiveRefreshing(false)
    }
  }

  const loadDeals = useCallback(async () => {
    setLoading(true)
    try {
      const [dealsRes, catsRes] = await Promise.all([
        api.getDeals({
          category: category || undefined,
          retailer: retailer || undefined,
          multi_store_only: multiStoreOnly,
          sort_by: sortBy,
          limit: 200,
        }),
        api.getCategories(),
      ])
      setData(dealsRes)
      setCategories(catsRes)
      setVisibleCount(PAGE_SIZE)
    } finally {
      setLoading(false)
    }
  }, [category, retailer, multiStoreOnly, sortBy])

  useEffect(() => {
    loadDeals()
  }, [loadDeals])

  const scoreBadgeClass = (score: number) => {
    if (score >= 75) return 'bg-sage text-cream'
    if (score >= 58) return 'bg-espresso text-cream'
    if (score >= 42) return 'bg-champagne text-espresso'
    return 'bg-[#F8E2DC] text-[#7D2B1D]'
  }

  return (
    <div className="space-y-6 pb-16">
      {/* Header Banner */}
      <section className="page-banner p-6 text-paper shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-champagne bg-panel px-3 py-1 text-xs font-bold text-espresso">
              <Flame className="h-3.5 w-3.5 text-honey" />
              Local catalog · 0 API credits
            </div>
            <h1 className="mt-2 text-2xl font-extrabold text-espresso sm:text-3xl">
              Verified Hot Deals & Cross-Store Savings
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-muted">
              Every deal below is computed from verified SQLite observations across Amazon, Flipkart, Blinkit, Zepto, and Instamart — filtered for genuine discounts and Deal Scores.
            </p>
          </div>
          {data && (
            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-2xl border border-line bg-panel px-4 py-3 text-center">
                <div className="text-xs text-muted">Tracked Deals</div>
                <div className="text-xl font-extrabold text-espresso">{data.total_deals}</div>
              </div>
              <div className="rounded-2xl border border-sage-line bg-sage-soft px-4 py-3 text-center">
                <div className="text-xs font-semibold text-sage">Multi-Store Matches</div>
                <div className="text-xl font-extrabold text-sage">{data.multi_store_count}</div>
              </div>
              <button
                type="button"
                onClick={handleRefreshLiveDeals}
                disabled={liveRefreshing}
                className="inline-flex items-center gap-2 rounded-xl bg-espresso px-4 py-3 text-xs font-bold text-cream shadow-sm transition hover:bg-coffee disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${liveRefreshing ? 'animate-spin' : ''}`} />
                {liveRefreshing ? 'Fetching live…' : 'Fetch Live Deals (≤1 cr)'}
              </button>
            </div>
          )}
        </div>
        {liveStatus && (
          <p className="mt-3 rounded-xl border border-champagne bg-panel px-3.5 py-2 text-xs font-medium text-coffee">
            {liveStatus}
          </p>
        )}
      </section>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-panel p-4 shadow-sm">
        <button
          type="button"
          onClick={() => setMultiStoreOnly((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
            multiStoreOnly
              ? 'border-espresso bg-espresso text-cream'
              : 'border-line bg-canvas text-copy hover:bg-inset'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          Multi-Store Compared Only
        </button>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Filter deals by category"
          className="rounded-xl border border-line bg-panel px-3 py-2 text-xs font-medium text-copy"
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
          className="rounded-xl border border-line bg-panel px-3 py-2 text-xs font-medium text-copy"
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
          <span className="text-xs font-semibold text-muted">Sort:</span>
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
                  ? 'bg-espresso text-cream'
                  : 'bg-inset text-copy hover:bg-inset'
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
            <div key={i} className="h-64 animate-pulse rounded-2xl bg-inset" />
          ))}
        </div>
      ) : !data || data.deals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-panel p-10 text-center">
          <p className="text-sm font-semibold text-copy">No deals match the current filters.</p>
          <Link to="/search" className="mt-3 inline-block text-xs font-bold text-honey underline">
            Search or fetch live products →
          </Link>
        </div>
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.deals.slice(0, visibleCount).map((deal) => (
              <Link
                key={deal.product_id}
                to={`/products/${deal.product_id}`}
                className="group flex flex-col justify-between rounded-2xl border border-line bg-panel p-5 shadow-[0_6px_18px_rgba(72,37,19,0.06)] transition hover:-translate-y-1 hover:border-honey hover:shadow-[0_14px_30px_rgba(72,37,19,0.12)]"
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
                    <span className="rounded-full border border-sage-line bg-sage-soft px-2.5 py-0.5 text-[11px] font-bold text-sage">
                      Save {formatINR(deal.cross_store_savings)}
                    </span>
                  ) : deal.discount_pct && deal.discount_pct > 0 ? (
                    <span className="rounded-full border border-champagne bg-[#F5E6D3] px-2.5 py-0.5 text-[11px] font-bold text-coffee">
                      {deal.discount_pct.toFixed(0)}% OFF MRP
                    </span>
                  ) : null}
                </div>

                <div className="flex gap-3">
                  <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-canvas p-1.5">
                    {deal.image_url ? (
                      <img src={deal.image_url} alt={deal.canonical_name} className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105" />
                    ) : (
                      <Tag className="h-6 w-6 text-copy" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="line-clamp-2 text-sm font-bold text-paper group-hover:text-honey">
                      {deal.canonical_name}
                    </h3>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {deal.retailers.map((r) => (
                        <span
                          key={r}
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            r === deal.best_retailer
                              ? 'bg-inset text-espresso border border-champagne'
                              : 'bg-inset text-copy'
                          }`}
                        >
                          {r}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-3 rounded-xl border border-line bg-inset px-3 py-2 text-[11px] font-medium text-copy">
                {[
                  deal.cross_store_savings && deal.cross_store_savings > 0
                    ? `Save ${formatINR(deal.cross_store_savings)} vs highest (${formatINR(deal.highest_store_price)})`
                    : null,
                  deal.discount_pct && deal.discount_pct > 0
                    ? `${deal.discount_pct.toFixed(0)}% below MRP`
                    : null,
                  `${deal.offer_count} listing${deal.offer_count === 1 ? '' : 's'} • ${deal.observation_count} obs`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>

              <div className="mt-3 border-t border-line pt-3">
                <div className="flex items-baseline justify-between">
                  <div>
                    <div className="text-[11px] font-medium text-muted">
                      Best on <span className="font-bold text-paper">{deal.best_retailer_display}</span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-extrabold text-espresso">{formatINR(deal.best_price)}</span>
                      {deal.mrp && deal.mrp > deal.best_price && (
                        <span className="text-xs text-muted line-through">{formatINR(deal.mrp)}</span>
                      )}
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-honey">
                    Price Graph <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </div>
              </Link>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-panel px-5 py-3.5 text-xs text-muted shadow-sm">
            <span>
              Showing <strong className="text-paper">{Math.min(visibleCount, data.deals.length)}</strong> of{' '}
              <strong className="text-paper">{data.deals.length}</strong> tracked deals
            </span>
            {visibleCount < data.deals.length && (
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-espresso px-4 py-2 text-xs font-bold text-cream transition hover:bg-coffee"
              >
                Load {Math.min(PAGE_SIZE, data.deals.length - visibleCount)} More Deals
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
