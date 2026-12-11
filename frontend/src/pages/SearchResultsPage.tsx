import {
  AlertCircle,
  Coins,
  ExternalLink,
  Filter,
  Layers,
  Link2,
  MapPin,
  PlusCircle,
  RefreshCw,
  Search,
  Zap,
} from 'lucide-react'
import React, { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { formatINR, IntegrationBadge } from '../components/StatusBadge'
import { useDebounce } from '../hooks/useDebounce'
import { api, SearchResponse } from '../services/api'

const CITY_PRESETS = [
  { label: 'Bengaluru HSR (560102)', lat: 12.9116, lon: 77.6389, pincode: '560102' },
  { label: 'Mumbai Andheri W (400053)', lat: 19.1364, lon: 72.8296, pincode: '400053' },
  { label: 'Delhi CP (110001)', lat: 28.6315, lon: 77.2167, pincode: '110001' },
  { label: 'Gurugram Sec 29 (122001)', lat: 28.4683, lon: 77.0628, pincode: '122001' },
  { label: 'Hyderabad Gachibowli (500032)', lat: 17.4401, lon: 78.3489, pincode: '500032' },
  { label: 'Pune Kothrud (411038)', lat: 18.5074, lon: 73.8077, pincode: '411038' },
]

const LIVE_PLATFORM_OPTIONS = [
  { key: 'amazon', label: 'Amazon' },
  { key: 'flipkart', label: 'Flipkart' },
  { key: 'blinkit', label: 'Blinkit' },
  { key: 'zepto', label: 'Zepto' },
  { key: 'instamart', label: 'Instamart' },
]

export function SearchResultsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()

  const [query, setQuery] = useState(searchParams.get('q') || '')
  const [retailerFilter, setRetailerFilter] = useState(searchParams.get('retailer') || '')
  const [categoryFilter, setCategoryFilter] = useState(searchParams.get('category') || '')
  const [cityIdx, setCityIdx] = useState(0)
  const [selectedLivePlatforms, setSelectedLivePlatforms] = useState<string[]>([
    'amazon',
    'flipkart',
    'blinkit',
    'zepto',
    'instamart',
  ])

  const [productUrlInput, setProductUrlInput] = useState('')
  const [urlLookupLoading, setUrlLookupLoading] = useState(false)
  const [urlLookupError, setUrlLookupError] = useState<string | null>(null)

  const [data, setData] = useState<SearchResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const debouncedQuery = useDebounce(query, 350)
  const city = CITY_PRESETS[cityIdx]

  const togglePlatform = (key: string) => {
    setSelectedLivePlatforms((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    )
  }

  const executeSearch = useCallback(
    async (qText: string, live: boolean, forceRefresh = false) => {
      setLoading(true)
      setError(null)
      try {
        const res = await api.searchProducts(
          qText,
          retailerFilter || undefined,
          categoryFilter || undefined,
          {
            live,
            forceRefresh,
            platforms: live && !retailerFilter ? selectedLivePlatforms : undefined,
            lat: city.lat,
            lon: city.lon,
            pincode: city.pincode,
          }
        )
        setData(res)
      } catch (err: unknown) {
        const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
        const code = (err as { code?: string })?.code
        if (code === 'ECONNABORTED' || code === 'ETIMEDOUT') {
          setError(
            live
              ? 'Live search is taking longer than expected. The provider may still be processing it; wait before trying again.'
              : 'The local search took too long. Please try again.'
          )
        } else {
          setError(msg || 'Failed to search products.')
        }
      } finally {
        setLoading(false)
      }
    },
    [retailerFilter, categoryFilter, city, selectedLivePlatforms]
  )

  useEffect(() => {
    const shouldLive = searchParams.get('live') === '1' && Boolean(debouncedQuery.trim())
    const nextParams = new URLSearchParams()
    if (debouncedQuery.trim()) nextParams.set('q', debouncedQuery.trim())
    if (retailerFilter) nextParams.set('retailer', retailerFilter)
    if (categoryFilter) nextParams.set('category', categoryFilter)
    setSearchParams(nextParams, { replace: true })

    executeSearch(debouncedQuery, shouldLive)
  }, [debouncedQuery, retailerFilter, categoryFilter, executeSearch, setSearchParams])

  const handleLiveSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!query.trim()) return
    executeSearch(query.trim(), true, false)
  }

  const handleLookupUrl = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!productUrlInput.trim()) return
    setUrlLookupLoading(true)
    setUrlLookupError(null)
    try {
      const res = await api.lookupUrl(productUrlInput.trim(), city.lat, city.lon, city.pincode)
      if (res.product_id) {
        navigate(`/products/${res.product_id}`)
      } else {
        await executeSearch(res.product_name, false)
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setUrlLookupError(msg || 'Failed to resolve or fetch product URL.')
    } finally {
      setUrlLookupLoading(false)
    }
  }

  const estimatedCreditCost = retailerFilter ? 1 : selectedLivePlatforms.length

  return (
    <div className="space-y-6 pb-16">
      {/* Search Controls */}
      <form onSubmit={handleLiveSearchSubmit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search products, brands, models..."
              className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>
          <div className="flex items-center gap-2 md:col-span-3">
            <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
            <select
              value={cityIdx}
              onChange={(e) => setCityIdx(Number(e.target.value))}
              aria-label="Delivery location"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
            >
              {CITY_PRESETS.map((c, idx) => (
                <option key={c.pincode} value={idx}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2 md:col-span-3">
            <Filter className="h-4 w-4 shrink-0 text-slate-400" />
            <select
              value={retailerFilter}
              onChange={(e) => setRetailerFilter(e.target.value)}
              aria-label="Filter by retailer"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-emerald-500 focus:outline-none"
            >
              <option value="">All Platforms</option>
              <option value="amazon">Amazon India</option>
              <option value="flipkart">Flipkart</option>
              <option value="blinkit">Blinkit</option>
              <option value="zepto">Zepto</option>
              <option value="instamart">Swiggy Instamart</option>
              <option value="croma">Croma</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={loading || !query.trim() || (!retailerFilter && selectedLivePlatforms.length === 0)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Zap className="h-4 w-4" />
              Live Fetch ({estimatedCreditCost} cr)
            </button>
          </div>
        </div>

        {/* Credit-saving platform toggles */}
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <input
            type="text"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            placeholder="Filter category..."
            className="w-44 rounded-xl border border-slate-200 px-3 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
          />
          <span className="ml-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
            <Coins className="h-3.5 w-3.5 text-emerald-600" />
            Live Fetch Stores:
          </span>
          {LIVE_PLATFORM_OPTIONS.map((p) => {
            const checked = selectedLivePlatforms.includes(p.key)
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => togglePlatform(p.key)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  checked
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100'
                }`}
              >
                {p.label}
              </button>
            )
          })}
          <button
            type="button"
            onClick={() => setSelectedLivePlatforms(['amazon', 'flipkart'])}
            className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-200"
          >
            E-Commerce (2 cr)
          </button>
          <button
            type="button"
            onClick={() => setSelectedLivePlatforms(['blinkit', 'zepto', 'instamart'])}
            className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-200"
          >
            Quick-Comm (3 cr)
          </button>
        </div>

        {data && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
            <span className="font-semibold text-slate-700">{data.message}</span>
            {data.cache_hit && query.trim() && (
              <button
                type="button"
                onClick={() => executeSearch(query.trim(), true, true)}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-100"
              >
                <RefreshCw className="h-3 w-3" />
                Force Refresh ({estimatedCreditCost} cr)
              </button>
            )}
            <div className="ml-auto flex flex-wrap gap-1.5">
              {data.retailer_statuses.map((s) => (
                <span key={s.retailer} className="inline-flex items-center gap-1 rounded-md bg-slate-50 px-2 py-0.5">
                  <span className="font-medium">{s.display_name}:</span>
                  <IntegrationBadge status={s.status} />
                </span>
              ))}
            </div>
          </div>
        )}
      </form>

      {/* Direct Product URL Lookup */}
      <form onSubmit={handleLookupUrl} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <Link2 className="h-4 w-4 text-emerald-600" />
            <span>Track Product by Store URL (0 cr resolve + cached or 1 cr item fetch):</span>
          </div>
          <div className="flex flex-1 gap-2">
            <input
              type="url"
              value={productUrlInput}
              onChange={(e) => setProductUrlInput(e.target.value)}
              placeholder="Paste product link (e.g., https://www.croma.com/.../p/317418)"
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={urlLookupLoading || !productUrlInput.trim()}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {urlLookupLoading ? 'Looking up...' : 'Fetch Item'}
            </button>
          </div>
        </div>
        {urlLookupError && <p className="mt-2 text-xs font-medium text-rose-700">{urlLookupError}</p>}
      </form>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {data && data.live_connector_errors.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <p className="font-semibold">Some active connectors reported errors during live query:</p>
          <ul className="mt-1 list-disc pl-5">
            {data.live_connector_errors.map((e) => (
              <li key={e.retailer}>
                {e.retailer}: {e.error}
              </li>
            ))}
          </ul>
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-56 animate-pulse rounded-2xl bg-slate-200" />
          ))}
        </div>
      ) : data && data.results.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <h3 className="text-base font-bold text-slate-900">No Matching Products Found</h3>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600">{data.message}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <PlusCircle className="h-4 w-4" />
              Record Observed Price / Import CSV
            </Link>
            <Link
              to="/integrations"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              View Platform Statuses
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data?.results.map((product) => (
            <Link
              key={product.id}
              to={`/products/${product.id}`}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-400 hover:shadow-md"
            >
              <div>
                <div className="mb-3 flex items-start justify-between gap-2">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-50">
                    {product.image_url ? (
                      <img src={product.image_url} alt={product.canonical_name} className="h-full w-full object-contain" />
                    ) : (
                      <span className="text-xs font-bold text-slate-400">NO IMG</span>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {product.category && (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                        {product.category}
                      </span>
                    )}
                    {product.offer_count >= 2 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                        <Layers className="h-3 w-3" />
                        {product.offer_count} Offers Compared
                      </span>
                    )}
                    {product.observation_count >= 10 ? (
                      <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                        ML Forecast Ready
                      </span>
                    ) : product.observation_count >= 5 ? (
                      <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                        AI Verdict Ready
                      </span>
                    ) : null}
                  </div>
                </div>

                <h3 className="line-clamp-2 text-base font-bold text-slate-900 group-hover:text-emerald-700">
                  {product.canonical_name}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {[product.brand, product.variant].filter(Boolean).join(' • ') || 'Canonical Product'}
                </p>
              </div>

              <div className="mt-5 border-t border-slate-100 pt-4">
                <div className="flex items-baseline justify-between">
                  <div>
                    <div className="text-xs text-slate-500">Lowest verified price</div>
                    <div className="text-xl font-extrabold text-emerald-700">
                      {formatINR(product.lowest_current_price)}
                    </div>
                  </div>
                  <div className="text-right text-xs text-slate-500">
                    {product.cheapest_retailer && (
                      <div className="font-semibold uppercase text-slate-700">{product.cheapest_retailer}</div>
                    )}
                    <div>
                      {product.offer_count} listing(s) • {product.observation_count} obs
                    </div>
                  </div>
                </div>
                <div className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  View Price Graph & Compare <ExternalLink className="h-3.5 w-3.5" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
