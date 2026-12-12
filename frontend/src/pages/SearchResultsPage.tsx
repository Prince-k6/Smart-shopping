import {
  AlertCircle,
  Link2,
  PlusCircle,
  RefreshCw,
  Search,
  Zap,
} from 'lucide-react'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ProductGrid, ProductGridLoading } from '../components/ProductGrid'
import { api, SearchResponse } from '../services/api'

const CATEGORY_PRESETS = [
  'Smartphones',
  'Laptops',
  'Electronics & Appliances',
  'Mobile Accessories',
  'Audio & Earbuds',
  'Groceries & Essentials',
  'Personal Care',
  'Skincare',
  'Fashion & Accessories',
  'Stationery & Books',
  'Dairy & Beverages',
  'Other',
]

const STORE_GROUPS = [
  { label: 'E-Commerce', stores: [
    { key: 'amazon', label: 'Amazon' },
    { key: 'flipkart', label: 'Flipkart' },
  ] },
  { label: 'Quick Commerce', stores: [
    { key: 'blinkit', label: 'Blinkit' },
    { key: 'zepto', label: 'Zepto' },
    { key: 'instamart', label: 'Instamart' },
  ] },
]

export function SearchResultsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()

  const query = searchParams.get('q') || ''
  const categoryFilter = searchParams.get('category') || ''
  const initialLookup = searchParams.get('live')
  const [selectedLivePlatforms, setSelectedLivePlatforms] = useState<string[]>(['amazon'])
  const [categoryOptions, setCategoryOptions] = useState<string[]>(CATEGORY_PRESETS)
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

  useEffect(() => {
    api.getCategories()
      .then((categories) => {
        const dynamicCategories = categories
          .map((item) => item.category)
          .filter((category): category is string => Boolean(category))
        setCategoryOptions((current) =>
          Array.from(new Set([...current, ...dynamicCategories])).sort((a, b) => a.localeCompare(b))
        )
      })
      .catch(() => {})
  }, [])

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
        const search = (fetchLive: boolean, stores?: string[]) =>
          api.searchProducts(qText.trim(), undefined, categoryFilter || undefined, {
            live: fetchLive,
            platforms: stores,
            forceRefresh,
          })
        let result = await search(mode === 'live' && live, mode === 'live' ? selectedLivePlatforms : undefined)
        if (request !== latestSearch.current) return
        if (mode === 'auto' && live && result.results.length === 0) {
          result = await search(true, ['amazon'])
        }
        if (request === latestSearch.current) setData(result)
      } catch (err: unknown) {
        if (request !== latestSearch.current) return
        setData(null)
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
    [categoryFilter, selectedLivePlatforms]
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
    if (loading || !query.trim() || selectedLivePlatforms.length === 0) return
    executeSearch(query.trim(), 'live', false)
  }

  const handleLookupUrl = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!productUrlInput.trim()) return
    setUrlLookupLoading(true)
    setUrlLookupError(null)
    try {
      const res = await api.lookupUrl(productUrlInput.trim())
      if (res.product_id) {
        navigate(`/products/${res.product_id}`)
      } else {
        setSearchParams({ q: res.product_name })
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail
      setUrlLookupError(msg || 'Failed to resolve or fetch product URL.')
    } finally {
      setUrlLookupLoading(false)
    }
  }

  return (
    <div className="space-y-6 pb-16">
      <h1>Compare prices</h1>
      {/* Search Controls */}
      <form onSubmit={handleLiveSearchSubmit} className="rounded-2xl border border-line bg-panel p-5 shadow-sm">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-10">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="text"
              aria-label="Search products"
              value={query}
              onChange={(e) => editFilters('q', e.target.value)}
              placeholder="Search products, brands, models..."
              className="w-full rounded-xl border border-line py-2.5 pl-10 pr-4 text-sm focus:border-honey focus:outline-none focus:ring-2 focus:ring-honey/20"
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={loading || !query.trim() || selectedLivePlatforms.length === 0}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-brass px-3 py-2.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              <Zap className="h-4 w-4" />
              Live Fetch
            </button>
          </div>
        </div>

        <div className="mt-3 grid gap-2 border-t border-line pt-3 sm:grid-cols-2">
          {STORE_GROUPS.map(({ label, stores }) => {
            const keys = stores.map(store => store.key)
            const allSelected = keys.every(key => selectedLivePlatforms.includes(key))
            return (
              <div key={label} role="group" aria-label={label} className="flex flex-wrap items-center gap-2 bg-canvas p-3">
                <span className="mr-1 text-xs font-bold text-copy">{label}</span>
                {stores.map(store => (
                  <button key={store.key} type="button" onClick={() => togglePlatform(store.key)}
                    aria-pressed={selectedLivePlatforms.includes(store.key)}
                    className="border border-line bg-panel px-3 py-2 text-xs text-copy hover:bg-inset aria-pressed:border-honey aria-pressed:bg-ember aria-pressed:text-honey">
                    {store.label}
                  </button>
                ))}
                <button type="button" className="ml-auto px-2 py-2 text-xs text-copy underline hover:text-honey"
                  onClick={() => selectStores(allSelected
                    ? selectedLivePlatforms.filter(key => !keys.includes(key))
                    : Array.from(new Set([...selectedLivePlatforms, ...keys])))}>
                  {allSelected ? 'Clear All' : 'Select All'}
                </button>
              </div>
            )
          })}
        </div>
        <p className="mt-3 text-xs text-muted">
          Typing searches the catalog for free. Live Fetch checks {selectedLivePlatforms.length} selected {selectedLivePlatforms.length === 1 ? 'store' : 'stores'} and may use API credits.
        </p>

        {data && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-xs text-muted">
            <span className="font-semibold text-copy">{data.message}</span>
            {data.cache_hit && query.trim() && (
              <button
                type="button"
                disabled={loading || selectedLivePlatforms.length === 0}
                onClick={() => executeSearch(query.trim(), 'live', true)}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-800 bg-amber-950 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-950"
              >
                <RefreshCw className="h-3 w-3" />
                  Force Refresh
              </button>
            )}
              <select
                value={categoryFilter}
                onChange={(e) => editFilters('category', e.target.value)}
                aria-label="Filter by category"
                className="ml-auto w-44 shrink-0 rounded-xl border border-line bg-panel px-3 py-1.5 text-xs text-copy focus:border-honey focus:outline-none"
              >
                <option value="">All Categories</option>
                {categoryOptions.map((category) => (
                  <option key={category} value={category}>{category}</option>
                ))}
              </select>
          </div>
        )}
      </form>

      {/* Direct Product URL Lookup */}
      <form onSubmit={handleLookupUrl} className="rounded-2xl border border-line bg-panel p-4 shadow-sm">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2 text-xs font-semibold text-copy">
            <Link2 className="h-4 w-4 text-honey" />
            <span>Track a store link · Up to 1 credit for a fresh price</span>
          </div>
          <div className="flex flex-1 gap-2">
            <input
              type="url"
              aria-label="Store product URL"
              value={productUrlInput}
              onChange={(e) => setProductUrlInput(e.target.value)}
              placeholder="Paste product link (e.g., https://www.croma.com/.../p/317418)"
              className="flex-1 rounded-xl border border-line px-3 py-2 text-xs focus:border-honey focus:outline-none"
            />
            <button
              type="submit"
              disabled={urlLookupLoading || !productUrlInput.trim()}
              className="rounded-xl bg-brass px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {urlLookupLoading ? 'Looking up...' : 'Fetch Item'}
            </button>
          </div>
        </div>
        {urlLookupError && <p className="mt-2 text-xs font-medium text-rose-200">{urlLookupError}</p>}
      </form>

      {!loading && data && data.live_connector_errors.length > 0 && (
        <p role="alert" className="text-sm text-rose-200">
          Could not get live prices from {data.live_connector_errors.map(e => e.retailer).join(', ')}.
          {' '}Try again later or select a different store.
        </p>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-800 bg-rose-950 p-4 text-sm text-rose-200">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <ProductGridLoading />
      ) : data && data.results.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-panel p-10 text-center">
          <h3 className="text-base font-bold text-paper">No Matching Products Found</h3>
          <p className="mx-auto mt-2 max-w-xl text-sm text-copy">{data.message}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 rounded-xl bg-brass px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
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
        data && <ProductGrid items={data.results} />
      )}
    </div>
  )
}
