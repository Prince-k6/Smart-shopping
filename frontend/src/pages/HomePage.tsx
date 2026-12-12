import { ArrowRight, Coins, History, Link2, ScanSearch, Search, TrendingUp } from 'lucide-react'
import { ProductGrid } from '../components/ProductGrid'
import { ShopHero } from '../components/ShopHero'
import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, DealsFeedResponse } from '../services/api'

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
  const [liveOnSearch, setLiveOnSearch] = useState(true)
  const [urlInput, setUrlInput] = useState('')
  const [urlLoading, setUrlLoading] = useState(false)
  const [urlError, setUrlError] = useState<string | null>(null)

  const [categories, setCategories] = useState<Array<{ category: string; product_count: number }>>([])
  const [dealsData, setDealsData] = useState<DealsFeedResponse | null>(null)
  const [creditsAvailable, setCreditsAvailable] = useState<number | null>(null)
  const [loadingMeta, setLoadingMeta] = useState(true)
  const navigate = useNavigate()

  useEffect(() => {
    let active = true
    const dealsPromise = typeof api.getDeals === 'function' ? api.getDeals({ limit: 8 }) : Promise.resolve(null)
    const loadCredits = () => typeof api.getCredits === 'function' ? api.getCredits() : Promise.resolve(null)
    const creditsPromise = loadCredits()

    Promise.all([api.getCategories().catch(() => []), dealsPromise.catch(() => null), creditsPromise.catch(() => null)])
      .then(([cats, deals, creds]) => {
        if (!active) return
        setCategories(cats)
        if (deals) setDealsData(deals)
        if (creds?.configured && creds.credits) {
          const cObj = creds.credits as { summary?: { total_available?: number }; total_available?: number }
          const avail = cObj.summary?.total_available ?? cObj.total_available
          if (typeof avail === 'number') setCreditsAvailable(avail)
        }
      })
      .finally(() => {
        if (active) setLoadingMeta(false)
      })
      const refreshCredits = () => {
        loadCredits().then((creds) => {
          if (!active || !creds?.configured || !creds.credits) return
          const cObj = creds.credits as { summary?: { total_available?: number }; total_available?: number }
          const avail = cObj.summary?.total_available ?? cObj.total_available
          if (typeof avail === 'number') setCreditsAvailable(avail)
        }).catch(() => {})
      }
      window.addEventListener('pricelens:credits-changed', refreshCredits)
    return () => {
      active = false
        window.removeEventListener('pricelens:credits-changed', refreshCredits)
    }
  }, [])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = query.trim()
    navigate(`/search?q=${encodeURIComponent(trimmed)}${trimmed && liveOnSearch ? '&live=auto' : ''}`)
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
    <div className="home-page">
      <ShopHero live={liveOnSearch} />

      <section id="catalog-search" aria-label="Product search" className="search-dock">
        <div className="search-dock-head">
          <div>
            <h2>Find a product</h2>
            <p>Compare prices across Indian stores and see how they change over time.</p>
          </div>
          <div className="search-modes" role="group" aria-label="Search method">
            <button type="button" aria-pressed={heroTab === 'search'} onClick={() => setHeroTab('search')}><Search size={15} /> Search catalog</button>
            <button type="button" aria-pressed={heroTab === 'url'} onClick={() => setHeroTab('url')}><Link2 size={15} /> Paste store URL</button>
          </div>
        </div>
        {heroTab === 'search' ? (
          <form onSubmit={handleSubmit}>
            <div className="search-line">
              <Search size={20} aria-hidden="true" />
              <input type="search" aria-label="Product name or model" value={query} onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by product name, brand, or model…" />
              <button type="submit">Search Prices <ArrowRight size={17} /></button>
            </div>
            <div className="search-options">
              <label><input type="checkbox" checked={liveOnSearch} onChange={(e) => setLiveOnSearch(e.target.checked)} />
                Search Amazon if the catalog has no matches <small>(up to 1 credit)</small></label>
              {creditsAvailable !== null && <span className="credit-note"><Coins size={14} /> {creditsAvailable} credits available</span>}
              <div className="suggestions" aria-label="Suggested catalog searches">
                <span>Try</span>
                {QUICK_SEARCH_CHIPS.map(chip => <Link key={chip} to={`/search?q=${encodeURIComponent(chip)}${liveOnSearch ? '&live=auto' : ''}`}>{chip}</Link>)}
              </div>
            </div>
          </form>
        ) : (
          <form onSubmit={handleUrlResolve}>
            <div className="search-line">
              <Link2 size={20} aria-hidden="true" />
              <input type="url" required aria-label="Store product URL" value={urlInput} onChange={(e) => setUrlInput(e.target.value)}
                placeholder="Paste a product link from a supported store…" />
              <button type="submit" disabled={urlLoading || !urlInput.trim()}>{urlLoading ? 'Resolving…' : 'Track & Compare'} <ArrowRight size={17} /></button>
            </div>
            <p className="dock-note">Link resolution uses 0 credits. We check the catalog before fetching live prices.</p>
            {urlError && <p className="dock-error" role="alert">{urlError}</p>}
          </form>
        )}
      </section>

      {dealsData && dealsData.deals.length > 0 && (
        <section>
          <div className="section-heading">
            <div>
              <h2 className="text-xl font-bold text-paper">Verified deals</h2>
              <p className="text-sm text-muted">
                {dealsData.multi_store_count} multi-store comparisons · No credits used
              </p>
            </div>
            <Link to="/deals" className="text-sm font-semibold text-honey hover:underline">
              View all deals →
            </Link>
          </div>

          <ProductGrid items={dealsData.deals} />
        </section>
      )}

      {/* Dynamic Categories */}
      <section>
        <div className="section-heading">
          <div>
            <h2 className="text-xl font-bold text-paper">Tracked categories</h2>
            <p className="text-sm text-muted">Browse the categories in your local catalog.</p>
          </div>
          <Link to="/search" className="text-sm font-semibold text-honey hover:underline">
            Browse all products →
          </Link>
        </div>

        {loadingMeta ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-2xl bg-inset" />
            ))}
          </div>
        ) : categories.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-panel p-6 text-center">
            <p className="text-sm font-medium text-copy">No tracked categories in the database yet.</p>
            <p className="mt-1 text-xs text-muted">
              Categories appear automatically as products are collected via active retailer APIs or user-submitted observations.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {categories.map((cat) => (
              <Link
                key={cat.category}
                to={`/search?category=${encodeURIComponent(cat.category)}`}
                className="rounded-2xl border border-line bg-panel p-4 shadow-sm transition hover:border-honey hover:shadow"
              >
                <div className="text-sm font-bold text-paper">{cat.category}</div>
                <div className="mt-1 text-xs text-muted">{cat.product_count} products</div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* How It Works */}
      <section className="method-section">
        <div className="section-heading">
          <h2>How PriceLens works</h2>
          <Link to="/methodology">Our methodology →</Link>
        </div>
        <div className="method-deck">
          <article>
            <ScanSearch size={32} strokeWidth={1.5} />
            <h3>Product matching</h3>
            <p>PriceLens checks the brand, model, storage, and pack size before comparing listings. A 128 GB phone and its 256 GB version stay separate.</p>
          </article>
          <article>
            <History size={32} strokeWidth={1.5} />
            <h3>Price history</h3>
            <p>Each verified price gets a timestamp and a source. Open a product to follow its price across stores and see what it cost before today.</p>
          </article>
          <article>
            <TrendingUp size={32} strokeWidth={1.5} />
            <h3>Price forecasts</h3>
            <p>PriceLens tests its forecasts against observed prices. Buy or wait advice appears when there is enough history to support it.</p>
          </article>
        </div>
      </section>
    </div>
  )
}
