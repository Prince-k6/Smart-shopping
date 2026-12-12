import { Flame, Layers } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ProductGrid, ProductGridLoading } from '../components/ProductGrid'
import { api, DealsFeedResponse } from '../services/api'

export function HotDealsPage() {
  const [data, setData] = useState<DealsFeedResponse | null>(null)
  const [categories, setCategories] = useState<Array<{ category: string; product_count: number }>>([])
  const [category, setCategory] = useState('')
  const [retailer, setRetailer] = useState('')
  const [multiStoreOnly, setMultiStoreOnly] = useState(false)
  const [sortBy, setSortBy] = useState<'score' | 'savings' | 'discount'>('score')
  const [loading, setLoading] = useState(true)

  const [error, setError] = useState(false)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    api.getCategories().then(cats => {
      if (active) setCategories(cats)
    }).catch(() => {})
    return () => { active = false }
  }, [retry])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(false)
    api.getDeals({
      category: category || undefined,
      retailer: retailer || undefined,
      multi_store_only: multiStoreOnly,
      sort_by: sortBy,
      limit: 36,
    }).then(deals => {
      if (active) setData(deals)
    }).catch(() => {
      if (active) setError(true)
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [category, retailer, multiStoreOnly, sortBy, retry])

  return (
    <div className="space-y-6 pb-16">
      {/* Header Banner */}
      <section className="page-banner p-6 text-white shadow-md sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-ember px-3 py-1 text-xs font-bold text-honey">
              <Flame className="h-3.5 w-3.5 text-honey" />
              Local catalog · 0 API credits
            </div>
            <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">
              Hot deals
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-copy">
              Compare verified discounts, savings across stores and price history.
            </p>
          </div>
          {data && (
            <div className="flex gap-3">
              <div className="rounded-2xl bg-white/10 px-4 py-3 text-center backdrop-blur">
                <div className="text-xs text-copy">Tracked Deals</div>
                <div className="text-xl font-extrabold">{data.total_deals}</div>
              </div>
              <div className="rounded-2xl bg-white/10 px-4 py-3 text-center backdrop-blur">
                <div className="text-xs text-copy">Multi-Store Matches</div>
                <div className="text-xl font-extrabold text-paper">{data.multi_store_count}</div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-panel p-4 shadow-sm">
        <button
          type="button"
          aria-pressed={multiStoreOnly}
          onClick={() => setMultiStoreOnly((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
            multiStoreOnly
              ? 'border-honey bg-brass text-white'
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

        <div className="ml-auto flex flex-wrap items-center gap-2">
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
              aria-pressed={sortBy === opt.id}
              onClick={() => setSortBy(opt.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                sortBy === opt.id
                  ? 'bg-brass text-white'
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
        <ProductGridLoading />
      ) : error ? (
        <div role="alert">Could not load deals. <button className="text-honey underline" onClick={() => setRetry(n => n + 1)}>Try again</button></div>
      ) : !data || data.deals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-panel p-10 text-center">
          <p className="text-sm font-semibold text-copy">No deals match the current filters.</p>
          <Link to="/search" className="mt-3 inline-block text-xs font-bold text-honey underline">
            Search or fetch live products →
          </Link>
        </div>
      ) : (
        <ProductGrid items={data.deals} />
      )}
    </div>
  )
}
