import {
  AlertCircle,
  ExternalLink,
  Layers,
  Link2,
  PlusCircle,
  RefreshCw,
  Search,
  Zap,
} from 'lucide-react'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  EMPTY_PRODUCT_FILTERS,
  ProductFilterState,
  ProductFiltersSidebar,
} from '../components/ProductFiltersSidebar'
import { formatINR } from '../components/StatusBadge'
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
  const retailerFilter = ''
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

  const PAGE_SIZE = 15
  const [data, setData] = useState<SearchResponse | null>(null)
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filters, setFilters] = useState<ProductFilterState>(EMPTY_PRODUCT_FILTERS)
  const [sortBy, setSortBy] = useState<'relevance' | 'price_asc' | 'price_desc' | 'offers'>('relevance')

  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [data, filters, sortBy])

  useEffect(() => {
    setFilters(EMPTY_PRODUCT_FILTERS)
  }, [query])

  const filteredProducts = useMemo(() => {
    const items = data?.results ?? []
    const matched = items.filter((product) => {
      if (filters.brands.length > 0) {
        const brand = (product.brand || '').trim().toLowerCase()
        if (!filters.brands.includes(brand)) return false
      }
      if (filters.connectivity.length > 0) {
        const conn = String(product.attributes?.connectivity || '').trim().toLowerCase()
        if (!filters.connectivity.includes(conn)) return false
      }
      if (filters.colors.length > 0) {
        const color = String(product.attributes?.color || '').trim().toLowerCase()
        if (!filters.colors.includes(color)) return false
      }
      if (filters.storage.length > 0) {
        const storage =
          product.attributes?.storage_gb !== null && product.attributes?.storage_gb !== undefined
            ? `${product.attributes.storage_gb}gb`.toLowerCase()
            : ''
        if (!filters.storage.includes(storage)) return false
      }
      if (filters.retailers.length > 0) {
        const retailer = (product.cheapest_retailer || '').trim().toLowerCase()
        if (!filters.retailers.includes(retailer)) return false
      }
      if (filters.priceMin !== null) {
        if (product.lowest_current_price === null || product.lowest_current_price < filters.priceMin) {
          return false
        }
      }
      if (filters.priceMax !== null) {
        if (product.lowest_current_price === null || product.lowest_current_price > filters.priceMax) {
          return false
        }
      }
      return true
    })

    if (sortBy === 'price_asc') {
      return [...matched].sort((a, b) => {
        const pa = a.lowest_current_price ?? Number.POSITIVE_INFINITY
        const pb = b.lowest_current_price ?? Number.POSITIVE_INFINITY
        return pa - pb
      })
    }
    if (sortBy === 'price_desc') {
      return [...matched].sort((a, b) => {
        const pa = a.lowest_current_price ?? -1
        const pb = b.lowest_current_price ?? -1
        return pb - pa
      })
    }
    if (sortBy === 'offers') {
      return [...matched].sort((a, b) => b.offer_count - a.offer_count)
    }
    return matched
  }, [data, filters, sortBy])

  const handleClearAllFilters = () => {
    setFilters(EMPTY_PRODUCT_FILTERS)
    if (categoryFilter) editFilters('category', '')
  }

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
          api.searchProducts(qText.trim(), retailerFilter || undefined, categoryFilter || undefined, {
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
        await executeSearch(res.product_name, 'catalog')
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
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-espresso px-3 py-2.5 text-xs font-bold text-cream hover:bg-coffee disabled:opacity-50"
            >
              <Zap className="h-4 w-4" />
              Live Fetch
            </button>
          </div>
        </div>

        <div className="mt-3 border-t border-line pt-3">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-canvas px-3 py-2">
            {LIVE_PLATFORM_OPTIONS.map((p) => {
              const checked = selectedLivePlatforms.includes(p.key)
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => togglePlatform(p.key)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                    checked
                      ? 'border-espresso bg-inset text-espresso'
                      : 'border-line bg-panel text-muted hover:bg-inset'
                  }`}
                >
                  {p.label}
                </button>
              )
            })}
            <button
              type="button"
              onClick={() => selectStores(LIVE_PLATFORM_OPTIONS.map((p) => p.key))}
              className="ml-auto rounded-lg bg-panel px-2 py-1 text-[11px] font-semibold text-copy ring-1 ring-line hover:bg-inset"
            >
              Select All
            </button>
          </div>
        </div>

        {data && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-xs text-muted">
            <span className="font-semibold text-copy">{data.message}</span>
              {data.cache_hit && query.trim() && (
              <button
                type="button"
                disabled={loading}
                onClick={() => executeSearch(query.trim(), 'live', true)}
                className="inline-flex items-center gap-1 rounded-lg border border-champagne bg-inset px-2.5 py-1 text-[11px] font-bold text-coffee hover:bg-champagne/30"
              >
                <RefreshCw className="h-3 w-3" />
                  Force Refresh
              </button>
            )}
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
              className="rounded-xl bg-espresso px-4 py-2 text-xs font-semibold text-cream hover:bg-coffee disabled:opacity-50"
            >
              {urlLookupLoading ? 'Looking up...' : 'Fetch Item'}
            </button>
          </div>
        </div>
        {urlLookupError && <p className="mt-2 text-xs font-medium text-[#7D2B1D]">{urlLookupError}</p>}
      </form>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-[#DFB5AA] bg-[#F8E2DC] p-4 text-sm text-[#7D2B1D]">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
          <div className="hidden h-96 animate-pulse rounded-2xl bg-inset lg:block" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-56 animate-pulse rounded-2xl bg-inset" />
            ))}
          </div>
        </div>
      ) : data && data.results.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-panel p-10 text-center">
          <h3 className="text-base font-bold text-paper">No Matching Products Found</h3>
          <p className="mx-auto mt-2 max-w-xl text-sm text-copy">{data.message}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {categoryFilter && (
              <button
                type="button"
                onClick={handleClearAllFilters}
                className="inline-flex items-center gap-2 rounded-xl border border-champagne bg-inset px-4 py-2.5 text-sm font-semibold text-espresso hover:bg-champagne/30"
              >
                Clear Category Filter
              </button>
            )}
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 rounded-xl bg-espresso px-4 py-2.5 text-sm font-semibold text-cream hover:bg-coffee"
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
        <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
          <ProductFiltersSidebar
            products={data?.results ?? []}
            categoryFilter={categoryFilter}
            categoryOptions={categoryOptions}
            onCategoryChange={(cat) => editFilters('category', cat)}
            filters={filters}
            onFiltersChange={setFilters}
            onClearAll={handleClearAllFilters}
          />

          <div className="space-y-4">
            {data && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-panel px-4 py-2.5 text-xs text-muted shadow-sm">
                <span>
                  Showing <strong className="text-paper">{Math.min(visibleCount, filteredProducts.length)}</strong> of{' '}
                  <strong className="text-paper">{filteredProducts.length}</strong> products
                  {filteredProducts.length !== data.results.length && (
                    <span> (filtered from {data.results.length})</span>
                  )}
                </span>
                <label className="flex items-center gap-2 text-xs text-copy">
                  <span className="font-semibold text-muted">Sort by</span>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                    className="rounded-lg border border-line bg-canvas px-2.5 py-1 text-xs font-semibold text-paper focus:border-honey focus:outline-none"
                  >
                    <option value="relevance">Relevance</option>
                    <option value="price_asc">Price: Low to High</option>
                    <option value="price_desc">Price: High to Low</option>
                    <option value="offers">Most Offers</option>
                  </select>
                </label>
              </div>
            )}

            {filteredProducts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-line bg-panel p-10 text-center">
                <h3 className="text-base font-bold text-paper">No Products Match These Filters</h3>
                <p className="mx-auto mt-2 max-w-md text-sm text-copy">
                  Try removing a brand, attribute, or price range filter to see more results.
                </p>
                <button
                  type="button"
                  onClick={handleClearAllFilters}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-espresso px-4 py-2 text-xs font-bold text-cream hover:bg-coffee"
                >
                  Clear All Filters
                </button>
              </div>
            ) : (
              <>
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {filteredProducts.slice(0, visibleCount).map((product) => (
                    <Link
                      key={product.id}
                      to={`/products/${product.id}`}
                      className="group flex flex-col justify-between rounded-2xl border border-line bg-panel p-5 shadow-[0_6px_18px_rgba(72,37,19,0.06)] transition hover:-translate-y-1 hover:border-honey hover:shadow-[0_14px_30px_rgba(72,37,19,0.12)]"
                    >
                      <div>
                        <div className="mb-3 flex items-start justify-between gap-2">
                          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-canvas p-1.5">
                            {product.image_url ? (
                              <img src={product.image_url} alt={product.canonical_name} className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-105" />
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
                              <span className="inline-flex items-center gap-1 rounded-full border border-champagne bg-inset px-2 py-0.5 text-[11px] font-bold text-espresso">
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
                            <div className="text-2xl font-extrabold text-espresso">
                              {product.lowest_current_price !== null ? (
                                formatINR(product.lowest_current_price)
                              ) : (
                                <span className="text-sm font-medium text-muted">Price unavailable</span>
                              )}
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

                {visibleCount < filteredProducts.length && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-panel px-5 py-3.5 text-xs text-muted shadow-sm">
                    <span>
                      Showing <strong className="text-paper">{Math.min(visibleCount, filteredProducts.length)}</strong> of{' '}
                      <strong className="text-paper">{filteredProducts.length}</strong> products
                    </span>
                    <button
                      type="button"
                      onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-espresso px-4 py-2 text-xs font-bold text-cream transition hover:bg-coffee"
                    >
                      Load {Math.min(PAGE_SIZE, filteredProducts.length - visibleCount)} More Products
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
