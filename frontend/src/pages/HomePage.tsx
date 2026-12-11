import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  Coins,
  Database,
  Flame,
  Layers,
  Link2,
  Search,
  Sparkles,
  Tag,
  TrendingDown,
  Wallet,
} from 'lucide-react'
import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { formatINR, IntegrationBadge } from '../components/StatusBadge'
import { api, DealsFeedResponse, IntegrationStatusInfo } from '../services/api'

const QUICK_SEARCH_CHIPS = [
  'iPhone 16',
  'iPhone 16e',
  'OnePlus Nord 6',
  'Nord CE6',
  'Pixel 11',
  'Galaxy S25',
]

export function HomePage() {
  const [heroTab, setHeroTab] = useState<'search' | 'url'>('search')
  const [query, setQuery] = useState('')
  const [liveOnSearch, setLiveOnSearch] = useState(false)
  const [urlInput, setUrlInput] = useState('')
  const [urlLoading, setUrlLoading] = useState(false)
  const [urlError, setUrlError] = useState<string | null>(null)

  const [statuses, setStatuses] = useState<IntegrationStatusInfo[]>([])
  const [categories, setCategories] = useState<Array<{ category: string; product_count: number }>>([])
  const [dealsData, setDealsData] = useState<DealsFeedResponse | null>(null)
  const [creditsAvailable, setCreditsAvailable] = useState<number | null>(null)
  const [loadingMeta, setLoadingMeta] = useState(true)
  const navigate = useNavigate()

  useEffect(() => {
    let active = true
    const dealsPromise = typeof api.getDeals === 'function' ? api.getDeals({ limit: 6 }) : Promise.resolve(null)
    const creditsPromise = typeof api.getCredits === 'function' ? api.getCredits() : Promise.resolve(null)

    Promise.all([api.getIntegrations(), api.getCategories(), dealsPromise, creditsPromise])
      .then(([ints, cats, deals, creds]) => {
        if (!active) return
        setStatuses(ints)
        setCategories(cats)
        if (deals) setDealsData(deals)
        if (creds?.configured && creds.credits) {
          const cObj = creds.credits as { summary?: { total_available?: number }; total_available?: number }
          const avail = cObj.summary?.total_available ?? cObj.total_available
          if (typeof avail === 'number') setCreditsAvailable(avail)
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingMeta(false)
      })
    return () => {
      active = false
    }
  }, [])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = query.trim()
    navigate(`/search?q=${encodeURIComponent(trimmed)}${trimmed && liveOnSearch ? '&live=1' : ''}`)
  }

  const handleUrlResolve = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!urlInput.trim() || typeof api.lookupUrl !== 'function') return
    setUrlLoading(true)
    setUrlError(null)
    try {
      const res = await api.lookupUrl(urlInput.trim())
      if (res.product_id) {
        navigate(`/products/${res.product_id}`)
      } else {
        navigate(`/search?q=${encodeURIComponent(res.product_name)}`)
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setUrlError(msg || 'Could not resolve product URL. Check link and try again.')
    } finally {
      setUrlLoading(false)
    }
  }

  return (
    <div className="space-y-12 pb-16">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-900 px-6 py-12 text-white shadow-xl sm:px-12 sm:py-14">
        <div className="mx-auto max-w-4xl text-center">
          <div className="mb-4 inline-flex flex-wrap items-center justify-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-xs font-semibold text-emerald-200 backdrop-blur">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            <span>PriceLens Smart Shopping • Price Graph • Deal Score • Spend Lens</span>
            {creditsAvailable !== null && (
              <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-emerald-500/25 px-2 py-0.5 text-[11px] font-bold text-emerald-100">
                <Coins className="h-3 w-3" />
                {creditsAvailable} API Credits Ready
              </span>
            )}
          </div>

          <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">
            Track <span className="text-emerald-300">Price History</span>, Compare Stores &{' '}
            <span className="text-teal-200">Spot Fake Deals</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-sm text-slate-200 sm:text-base">
            Compare verified prices across Amazon India, Flipkart, Blinkit, Zepto, Swiggy Instamart, and Croma.
            Check Deal Scores, view real SQLite Price Graphs, and get ML-backed Buy Now or Wait advice.
          </p>

          {/* Hero Mode Tabs */}
          <div className="mx-auto mt-7 max-w-3xl">
            <div className="mb-3 inline-flex rounded-xl bg-white/10 p-1 backdrop-blur">
              <button
                type="button"
                onClick={() => setHeroTab('search')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-bold transition ${
                  heroTab === 'search' ? 'bg-white text-slate-900 shadow' : 'text-slate-200 hover:text-white'
                }`}
              >
                <Search className="h-3.5 w-3.5" />
                Search Catalog / Live Stores
              </button>
              <button
                type="button"
                onClick={() => setHeroTab('url')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-bold transition ${
                  heroTab === 'url' ? 'bg-white text-slate-900 shadow' : 'text-slate-200 hover:text-white'
                }`}
              >
                <Link2 className="h-3.5 w-3.5" />
                Paste Store URL (Croma, Amazon, Flipkart...)
              </button>
            </div>

            {heroTab === 'search' ? (
              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search by product name, brand, model, or variant (e.g., Galaxy S24 256GB)..."
                      className="w-full rounded-xl border-0 bg-white py-3.5 pl-12 pr-4 text-sm text-slate-900 shadow-sm ring-1 ring-inset ring-slate-200 placeholder:text-slate-400 focus:ring-2 focus:ring-emerald-400"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3.5 text-sm font-extrabold text-slate-950 shadow-sm transition hover:bg-emerald-400"
                  >
                    {liveOnSearch ? 'Live Search' : 'Search Prices'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                  <label className="inline-flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={liveOnSearch}
                      onChange={(e) => setLiveOnSearch(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-emerald-400"
                    />
                    <span>
                      Fetch fresh QuickCommerceAPI prices (uses cache first; 0 credits if cached)
                    </span>
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-slate-400">Try (0 credits):</span>
                    {QUICK_SEARCH_CHIPS.map((chip) => (
                      <Link
                        key={chip}
                        to={`/search?q=${encodeURIComponent(chip)}`}
                        className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200 hover:bg-white/20"
                      >
                        {chip}
                      </Link>
                    ))}
                  </div>
                </div>
              </form>
            ) : (
              <form onSubmit={handleUrlResolve} className="space-y-2">
                <div className="flex flex-col gap-3 sm:flex-row">
                  <div className="relative flex-1">
                    <Link2 className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="url"
                      required
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="Paste product link from Amazon, Flipkart, Croma, Blinkit, Zepto, or Instamart..."
                      className="w-full rounded-xl border-0 bg-white py-3.5 pl-12 pr-4 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:ring-2 focus:ring-emerald-400"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={urlLoading || !urlInput.trim()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3.5 text-sm font-extrabold text-slate-950 shadow-sm transition hover:bg-emerald-400 disabled:opacity-50"
                  >
                    {urlLoading ? 'Resolving...' : 'Track & Compare'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
                <p className="text-left text-xs text-slate-300">
                  URL resolution uses QuickCommerce <code>/v1/item/resolve</code> (0 credits) + SQLite cache check before fetching live item data.
                </p>
                {urlError && <p className="text-left text-xs font-semibold text-rose-300">{urlError}</p>}
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Smart Shopping Toolkit Strip */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Smart Shopping Toolkit</h2>
            <p className="text-sm text-slate-500">
              Real-time cross-store comparison, historical price tracking, and AI-guided buying decisions.
            </p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Link
            to="/deals"
            className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-400 hover:shadow"
          >
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
              <Flame className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-slate-900 group-hover:text-emerald-700">Hot Deals & Drops</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Verified cross-store savings and Deal Score rankings from real SQLite observations.
            </p>
          </Link>

          <Link
            to="/search"
            className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-400 hover:shadow"
          >
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Layers className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-slate-900 group-hover:text-emerald-700">Cross-Store Compare</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Variant-safe RapidFuzz + TF-IDF matching across e-commerce & 10-min quick-commerce.
            </p>
          </Link>

          <Link
            to="/spend-lens"
            className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-400 hover:shadow"
          >
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
              <Wallet className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-slate-900 group-hover:text-emerald-700">Spend Lens</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Analyze monthly online expenses, platform breakdown, and real savings vs MRP.
            </p>
          </Link>

          <Link
            to="/dashboard"
            className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-400 hover:shadow"
          >
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <BellRing className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-slate-900 group-hover:text-emerald-700">Watchlist & Alerts</h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Set target prices and trigger automatic alerts whenever a verified price drops.
            </p>
          </Link>
        </div>
      </section>

      {/* Live Verified Hot Deals Showcase (0 API Credits) */}
      {dealsData && dealsData.deals.length > 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Top Verified Deals & Multi-Store Matches</h2>
              <p className="text-sm text-slate-500">
                Loaded directly from SQLite ({dealsData.multi_store_count} multi-store comparisons • 0 credits spent).
              </p>
            </div>
            <Link to="/deals" className="text-sm font-semibold text-emerald-700 hover:text-emerald-800">
              View all deals →
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {dealsData.deals.map((deal) => (
              <Link
                key={deal.product_id}
                to={`/products/${deal.product_id}`}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-400 hover:shadow-md"
              >
                <div>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white">
                      <Sparkles className="h-3 w-3" />
                      Deal Score {deal.deal_score}/100
                    </span>
                    {deal.cross_store_savings ? (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                        Save {formatINR(deal.cross_store_savings)}
                      </span>
                    ) : deal.discount_pct ? (
                      <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-bold text-orange-800">
                        -{deal.discount_pct.toFixed(0)}% MRP
                      </span>
                    ) : null}
                  </div>
                  <div className="flex gap-3">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-50">
                      {deal.image_url ? (
                        <img src={deal.image_url} alt={deal.canonical_name} className="h-full w-full object-contain" />
                      ) : (
                        <Tag className="h-5 w-5 text-slate-300" />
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
                            className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600"
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex items-baseline justify-between border-t border-slate-100 pt-3">
                  <div>
                    <span className="text-lg font-extrabold text-emerald-700">{formatINR(deal.best_price)}</span>
                    {deal.mrp && deal.mrp > deal.best_price && (
                      <span className="ml-2 text-xs text-slate-400 line-through">{formatINR(deal.mrp)}</span>
                    )}
                  </div>
                  <span className="text-xs font-semibold text-slate-500">on {deal.best_retailer_display}</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Dynamic Categories */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Tracked Product Categories</h2>
            <p className="text-sm text-slate-500">Dynamically derived from verified products stored in SQLite.</p>
          </div>
          <Link to="/search" className="text-sm font-semibold text-emerald-700 hover:text-emerald-800">
            Browse all products →
          </Link>
        </div>

        {loadingMeta ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-200" />
            ))}
          </div>
        ) : categories.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
            <p className="text-sm font-medium text-slate-700">No tracked categories in the database yet.</p>
            <p className="mt-1 text-xs text-slate-500">
              Categories appear automatically as products are collected via active retailer APIs or user-submitted observations.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {categories.map((cat) => (
              <Link
                key={cat.category}
                to={`/search?category=${encodeURIComponent(cat.category)}`}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-emerald-400 hover:shadow"
              >
                <div className="text-sm font-bold text-slate-900">{cat.category}</div>
                <div className="mt-1 text-xs text-slate-500">{cat.product_count} canonical product(s)</div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* How It Works */}
      <section>
        <h2 className="mb-4 text-xl font-bold text-slate-900">How PriceLens Intelligence Works</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <Layers className="h-5 w-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900">1. Variant-Safe Product Matching</h3>
            <p className="mt-2 text-sm text-slate-600">
              Normalizes titles and extracts brand, storage, RAM, color, pack size, and tier using RapidFuzz,
              TF-IDF cosine similarity, and strict validation so 128GB and 256GB models never merge.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Database className="h-5 w-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900">2. Append-Only Price History</h3>
            <p className="mt-2 text-sm text-slate-600">
              Every verified check appends a timestamped observation to SQLite with source attribution.
              Historical records are never overwritten or fabricated.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <TrendingDown className="h-5 w-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900">3. Evaluated ML Forecasting</h3>
            <p className="mt-2 text-sm text-slate-600">
              Compares Linear Regression and Random Forest models against a Moving Average baseline on
              chronological splits. Suppresses recommendations if data is insufficient or uncertain.
            </p>
          </div>
        </div>
      </section>

      {/* Platform Availability */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Target Platform Integration Status</h2>
            <p className="text-sm text-slate-500">
              Honest real-time compliance & credential status across all six Indian platforms.
            </p>
          </div>
          <Link to="/integrations" className="text-sm font-semibold text-emerald-700 hover:text-emerald-800">
            Full details →
          </Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {statuses.map((s) => (
            <div key={s.retailer} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900">{s.display_name}</h3>
                  <span className="text-xs uppercase tracking-wider text-slate-400">{s.platform_type}</span>
                </div>
                <IntegrationBadge status={s.status} />
              </div>
              <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-slate-600">{s.reason}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
