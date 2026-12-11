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
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { formatINR, IntegrationBadge } from '../components/StatusBadge'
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

  const query = searchParams.get('q') || ''
  const retailerFilter = searchParams.get('retailer') || ''
  const categoryFilter = searchParams.get('category') || ''
  const initialLookup = searchParams.get('live')
  const [cityIdx, setCityIdx] = useState(0)
  const [selectedLivePlatforms, setSelectedLivePlatforms] = useState<string[]>(['amazon'])
  const latestSearch = useRef(0)
  const pendingSearch = useRef<ReturnType<typeof setTimeout>>()

  function editFilters(name?: string, value?: string) {
    const params = new URLSearchParams(searchParams)
    params.delete('live')
    if (name) {
      if (value) params.set(name, value)
      else params.delete(name)
    }
    if (params.toString() !== searchParams.toString()) setSearchParams(params, { replace: true })
  }

  function selectStores(stores: string[]) {
    editFilters()
    setSelectedLivePlatforms(stores)
  }

  const [productUrlInput, setProductUrlInput] = useState('')
  const [urlLookupLoading, setUrlLookupLoading] = useState(false)
  const [urlLookupError, setUrlLookupError] = useState<string | null>(null)

  const [data, setData] = useState<SearchResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const city = CITY_PRESETS[cityIdx]

  const togglePlatform = (key: string) => {
    selectStores(selectedLivePlatforms.includes(key)
      ? selectedLivePlatforms.filter(store => store !== key) : [...selectedLivePlatforms, key])
  }

  const executeSearch = useCallback(
    async (qText: string, mode: 'catalog' | 'auto' | 'live', forceRefresh = false) => {
      clearTimeout(pendingSearch.current)
      const request = ++latestSearch.current
      const live = mode !== 'catalog' && Boolean(qText.trim())
      setLoading(true)
      setError(null)
      try {
        const location = { lat: city.lat, lon: city.lon, pincode: city.pincode }
        const search = (fetchLive: boolean, stores?: string[]) =>
          api.searchProducts(qText.trim(), retailerFilter || undefined, categoryFilter || undefined, {
            ...location, live: fetchLive, platforms: stores, forceRefresh,
          })
        let result = await search(mode === 'live' && live, mode === 'live' ? selectedLivePlatforms : undefined)
        if (request !== latestSearch.current) return
        if (mode === 'auto' && live && result.results.length === 0) {
          result = await search(true, ['amazon'])
        }
        if (request === latestSearch.current) setData(result)
      } catch (err: unknown) {
        if (request !== latestSearch.current) return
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
        if (request === latestSearch.current) setLoading(false)
      }
    },
    [retailerFilter, categoryFilter, city, selectedLivePlatforms]
  )

  useEffect(() => {
    const mode = initialLookup === 'auto' ? 'auto' : initialLookup === '1' ? 'live' : 'catalog'
    // Editing filters is local. Defer the initial lookup so a discarded StrictMode effect cannot bill twice.
    pendingSearch.current = setTimeout(() => void executeSearch(query, mode), 350)
    return () => {
      clearTimeout(pendingSearch.current)
      latestSearch.current += 1
    }
  }, [query, initialLookup, executeSearch])

  const handleLiveSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (loading || !query.trim() || retailerFilter === 'croma' || (!retailerFilter && !selectedLivePlatforms.length)) return
    executeSearch(query.trim(), 'live', false)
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
        await executeSearch(res.product_name, 'catalog')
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
      <h1>Compare prices</h1>
      {/* Search Controls */}
      <form onSubmit={handleLiveSearchSubmit} className="rounded-2xl border border-line bg-panel p-5 shadow-sm">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-4">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="text"
              value={query}
              onChange={(e) => editFilters('q', e.target.value)}
              placeholder="Search products, brands, models..."
              className="w-full rounded-xl border border-line py-2.5 pl-10 pr-4 text-sm focus:border-honey focus:outline-none focus:ring-2 focus:ring-honey/20"
            />
          </div>
          <div className="flex items-center gap-2 md:col-span-3">
            <MapPin className="h-4 w-4 shrink-0 text-muted" />
            <select
              value={cityIdx}
              onChange={(e) => { editFilters(); setCityIdx(Number(e.target.value)) }}
              aria-label="Delivery location"
              className="w-full rounded-xl border border-line bg-panel px-3 py-2.5 text-sm focus:border-honey focus:outline-none"
            >
              {CITY_PRESETS.map((c, idx) => (
                <option key={c.pincode} value={idx}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2 md:col-span-3">
            <Filter className="h-4 w-4 shrink-0 text-muted" />
            <select
              value={retailerFilter}
              onChange={(e) => editFilters('retailer', e.target.value)}
              aria-label="Filter by retailer"
              className="w-full rounded-xl border border-line bg-panel px-3 py-2.5 text-sm focus:border-honey focus:outline-none"
            >
              <option value="">All Platforms</option>
              <option value="amazon">Amazon India</option>
              <option value="flipkart">Flipkart</option>
              <option value="blinkit">Blinkit</option>
              <option value="zepto">Zepto</option>
              <option value="instamart">Swiggy Instamart</option>
              <option value="croma">Croma (catalog only)</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={loading || retailerFilter === 'croma' || !query.trim() || (!retailerFilter && selectedLivePlatforms.length === 0)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-brass px-3 py-2.5 text-xs font-bold text-white hover:bg-yellow-800 disabled:opacity-50"
            >
              <Zap className="h-4 w-4" />
              Live Fetch (up to {estimatedCreditCost} cr)
            </button>
          </div>
        </div>

        {/* Credit-saving platform toggles */}
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <input
            type="text"
            value={categoryFilter}
            onChange={(e) => editFilters('category', e.target.value)}
            placeholder="Filter category..."
            className="w-44 rounded-xl border border-line px-3 py-1.5 text-xs focus:border-honey focus:outline-none"
          />
          <span className="ml-1 inline-flex items-center gap-1 text-xs font-semibold text-copy">
            <Coins className="h-3.5 w-3.5 text-honey" />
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
                    ? 'border-honey bg-yellow-950 text-honey'
                    : 'border-line bg-canvas text-muted hover:bg-inset'
                }`}
              >
                {p.label}
              </button>
            )
          })}
          <button
            type="button"
            onClick={() => selectStores(['amazon', 'flipkart'])}
            className="rounded-lg bg-inset px-2 py-1 text-[11px] font-semibold text-copy hover:bg-inset"
          >
            E-Commerce (2 cr)
          </button>
          <button
            type="button"
            onClick={() => selectStores(['blinkit', 'zepto', 'instamart'])}
            className="rounded-lg bg-inset px-2 py-1 text-[11px] font-semibold text-copy hover:bg-inset"
          >
            Quick-Comm (3 cr)
          </button>
        </div>

        {data && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-xs text-muted">
            <span className="font-semibold text-copy">{data.message}</span>
            {data.cache_hit && query.trim() && (
              <button
                type="button"
                disabled={loading}
                onClick={() => executeSearch(query.trim(), 'live', true)}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-800 bg-amber-950 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-950"
              >
                <RefreshCw className="h-3 w-3" />
                Force Refresh ({estimatedCreditCost} cr)
              </button>
            )}
            <div className="ml-auto flex flex-wrap gap-1.5">
              {data.retailer_statuses.map((s) => (
                <span key={s.retailer} className="inline-flex items-center gap-1 rounded-md bg-canvas px-2 py-0.5">
                  <span className="font-medium">{s.display_name}:</span>
                  <IntegrationBadge status={s.status} />
                </span>
              ))}
            </div>
          </div>
        )}
      </form>

      {/* Direct Product URL Lookup */}
      <form onSubmit={handleLookupUrl} className="rounded-2xl border border-line bg-panel p-4 shadow-sm">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 text-xs font-semibold text-copy">
            <Link2 className="h-4 w-4 text-honey" />
            <span>Track Product by Store URL (0 cr resolve + cached or 1 cr item fetch):</span>
          </div>
          <div className="flex flex-1 gap-2">
            <input
              type="url"
              value={productUrlInput}
              onChange={(e) => setProductUrlInput(e.target.value)}
              placeholder="Paste product link (e.g., https://www.croma.com/.../p/317418)"
              className="flex-1 rounded-xl border border-line px-3 py-2 text-xs focus:border-honey focus:outline-none"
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
        {urlLookupError && <p className="mt-2 text-xs font-medium text-rose-200">{urlLookupError}</p>}
      </form>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-800 bg-rose-950 p-4 text-sm text-rose-200">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {data && data.live_connector_errors.length > 0 && (
        <div className="rounded-xl border border-amber-800 bg-amber-950 p-4 text-xs text-amber-200">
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
            <div key={i} className="h-56 animate-pulse rounded-2xl bg-inset" />
          ))}
        </div>
      ) : data && data.results.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-panel p-10 text-center">
          <h3 className="text-base font-bold text-paper">No Matching Products Found</h3>
          <p className="mx-auto mt-2 max-w-xl text-sm text-copy">{data.message}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 rounded-xl bg-brass px-4 py-2.5 text-sm font-semibold text-white hover:bg-yellow-800"
            >
              <PlusCircle className="h-4 w-4" />
              Record Observed Price / Import CSV
            </Link>
            <Link
              to="/integrations"
              className="inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm font-semibold text-copy hover:bg-canvas"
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
              className="group flex flex-col justify-between rounded-2xl border border-line bg-panel p-5 shadow-sm transition hover:border-honey hover:shadow-md"
            >
              <div>
                <div className="mb-3 flex items-start justify-between gap-2">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-canvas">
                    {product.image_url ? (
                      <img src={product.image_url} alt={product.canonical_name} className="h-full w-full object-contain" />
                    ) : (
                      <span className="text-xs font-bold text-muted">NO IMG</span>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {product.category && (
                      <span className="rounded-full bg-inset px-2.5 py-0.5 text-[11px] font-medium text-copy">
                        {product.category}
                      </span>
                    )}
                    {product.offer_count >= 2 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-yellow-950 px-2 py-0.5 text-[11px] font-bold text-honey">
                        <Layers className="h-3 w-3" />
                        {product.offer_count} Offers Compared
                      </span>
                    )}
                  </div>
                </div>

                <h3 className="line-clamp-2 text-base font-bold text-paper group-hover:text-honey">
                  {product.canonical_name}
                </h3>
                <p className="mt-1 text-xs text-muted">
                  {[product.brand, product.variant].filter(Boolean).join(' • ') || 'Canonical Product'}
                </p>
              </div>

              <div className="mt-5 border-t border-line pt-4">
                <div className="flex items-baseline justify-between">
                  <div>
                    <div className="text-xs text-muted">Lowest verified price</div>
                    <div className="text-xl font-extrabold text-honey">
                      {formatINR(product.lowest_current_price)}
                    </div>
                  </div>
                  <div className="text-right text-xs text-muted">
                    {product.cheapest_retailer && (
                      <div className="font-semibold uppercase text-copy">{product.cheapest_retailer}</div>
                    )}
                    <div>
                      {product.offer_count} listing(s) • {product.observation_count} obs
                    </div>
                  </div>
                </div>
                <div className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-honey">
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
