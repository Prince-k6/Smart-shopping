import { ArrowRight, CheckCircle2, Database, Layers, Search, TrendingDown } from 'lucide-react'
import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { IntegrationBadge } from '../components/StatusBadge'
import { api, IntegrationStatusInfo } from '../services/api'

export function HomePage() {
  const [query, setQuery] = useState('')
  const [statuses, setStatuses] = useState<IntegrationStatusInfo[]>([])
  const [categories, setCategories] = useState<Array<{ category: string; product_count: number }>>([])
  const [loadingMeta, setLoadingMeta] = useState(true)
  const navigate = useNavigate()

  useEffect(() => {
    let active = true
    Promise.all([api.getIntegrations(), api.getCategories()])
      .then(([ints, cats]) => {
        if (!active) return
        setStatuses(ints)
        setCategories(cats)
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
    navigate(`/search?q=${encodeURIComponent(trimmed)}${trimmed ? '&live=1' : ''}`)
  }

  return (
    <div className="space-y-12 pb-16">
      {/* Hero */}
      <section className="rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-brand-700 px-6 py-14 text-white shadow-lg sm:px-12">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1 text-xs font-semibold text-brand-100 backdrop-blur">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            100% Zero-Cost • Verified Sources Only • Explainable ML
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">
            Know <span className="text-brand-100">Where</span> and <span className="text-emerald-300">When</span> to Buy Across Indian Stores
          </h1>
          <p className="mt-4 text-base text-slate-200 sm:text-lg">
            Compare verified product offers across Amazon India, Flipkart, Croma, Blinkit, Zepto, and Swiggy Instamart.
            Track real timestamped price history and get transparent Buy Now or Wait guidance.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by product name, brand, model, or variant (e.g., Galaxy S24 256GB)..."
                className="w-full rounded-xl border-0 bg-white py-3.5 pl-12 pr-4 text-sm text-slate-900 shadow-sm ring-1 ring-inset ring-slate-200 placeholder:text-slate-400 focus:ring-2 focus:ring-brand-500"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3.5 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-emerald-400"
            >
              Search Prices
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-300">
            <Link to="/dashboard" className="underline decoration-slate-400 underline-offset-4 hover:text-white">
              Submit observed prices or import CSV history
            </Link>
            <span>•</span>
            <Link to="/integrations" className="underline decoration-slate-400 underline-offset-4 hover:text-white">
              Inspect live connector statuses
            </Link>
          </div>
        </div>
      </section>

      {/* Dynamic Categories */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Tracked Product Categories</h2>
            <p className="text-sm text-slate-500">Dynamically derived from verified products stored in SQLite.</p>
          </div>
          <Link to="/search" className="text-sm font-semibold text-brand-600 hover:text-brand-700">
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
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-brand-300 hover:shadow"
              >
                <div className="text-sm font-semibold text-slate-900">{cat.category}</div>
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
          <Link to="/integrations" className="text-sm font-semibold text-brand-600 hover:text-brand-700">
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
