import {
  ArrowRight,
  ArrowUpRight,
  Coins,
  Link2,
  Search,
  Sparkles,
  Tag,
} from 'lucide-react'
import React, { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { formatINR } from '../components/StatusBadge'
import { useScrollExperience } from '../hooks/useReveal'
import { api, DealsFeedResponse } from '../services/api'

const QUICK_SEARCH_CHIPS = [
  'iPhone 16',
  'iPhone 16e',
  'OnePlus Nord 6',
  'Nord CE6',
  'Pixel 11',
  'Galaxy S25',
]

const shoppingTools = [
  { to: '/deals', title: 'Hot deals', description: 'Find price drops and verified discounts.', shape: 'wave' },
  { to: '/search', title: 'Compare stores', description: 'See what the same product costs elsewhere.', shape: 'globe' },
  { to: '/spend-lens', title: 'Spend Lens', description: 'Explore your spending and savings.', shape: 'stack' },
  { to: '/dashboard', title: 'Watchlist', description: 'Set a target price and follow the drops.', shape: 'bloom' },
]

function ToolMotif({ shape }: { shape: string }) {
  return (
    <span className={`tool-motif motif-${shape}`} aria-hidden="true">
      {Array.from({ length: 12 }, (_, index) => (
        <i key={index} style={{ '--step': index } as React.CSSProperties} />
      ))}
    </span>
  )
}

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
  const pageRef = useRef<HTMLDivElement>(null)
  const heroRef = useRef<HTMLElement>(null)
  useScrollExperience(pageRef, heroRef)

  useEffect(() => {
    let active = true
    const dealsPromise = typeof api.getDeals === 'function' ? api.getDeals({ limit: 6 }) : Promise.resolve(null)
    const loadCredits = () => typeof api.getCredits === 'function' ? api.getCredits() : Promise.resolve(null)
    const creditsPromise = loadCredits()

    Promise.all([api.getCategories(), dealsPromise, creditsPromise])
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
      .catch(() => {})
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
    <div className="home-page" ref={pageRef}>
      <section className="home-hero" ref={heroRef} aria-labelledby="home-title">
        <div className="hero-copy">
          <h1 id="home-title">See the price.<br /><em>Know its worth.</em></h1>
          <p>Compare prices across Indian stores, follow price history, and decide when to buy.</p>
          <a className="hero-jump" href="#catalog-search">Explore prices <ArrowRight size={17} /></a>
        </div>
        <div className="gallery" aria-label="Explore the catalog">
          <div className="gallery-orbit" aria-hidden="true"><i /><i /><i /></div>
          <Link className="photo-card photo-camera" to="/search?q=camera&live=auto" aria-label="Compare cameras">
            <img src="/images/camera.webp" alt="" width="480" height="480" />
            <span>Cameras <ArrowUpRight size={16} /></span>
          </Link>
          <Link className="photo-card photo-audio" to="/search?q=headphones&live=auto" aria-label="Compare headphones">
            <img src="/images/headphones.webp" alt="" width="640" height="640" />
            <span>Headphones <ArrowUpRight size={16} /></span>
          </Link>
        </div>
      </section>

      <section id="catalog-search" aria-label="Product search" className="search-dock" data-reveal>
        <div className="search-dock-head">
          <h2>Find a product</h2>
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

      <section className="toolkit" aria-labelledby="toolkit-title">
        <h2 id="toolkit-title" data-reveal>Your shopping toolkit</h2>
        <div className="tool-grid">
          {shoppingTools.map((tool, idx) => (
            <Link
              to={tool.to}
              className={`tool-card tool-${tool.shape}`}
              key={tool.to}
              data-reveal
              style={{ '--reveal-delay': `${idx * 75}ms` } as React.CSSProperties}
            >
              <div className="tool-art"><ToolMotif shape={tool.shape} /><ArrowUpRight size={18} /></div>
              <h3>{tool.title}</h3>
              <p>{tool.description}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* Live Verified Hot Deals Showcase (0 API Credits) */}
      {dealsData && dealsData.deals.length > 0 && (
        <section>
          <div className="mb-4 flex items-center justify-between" data-reveal>
            <div>
              <h2 className="text-xl font-bold text-paper">Verified deals</h2>
              <p className="text-sm text-muted">
                Loaded directly from SQLite ({dealsData.multi_store_count} multi-store comparisons • 0 credits spent).
              </p>
            </div>
            <Link to="/deals" className="text-sm font-semibold text-honey hover:underline">
              View all deals →
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {dealsData.deals.map((deal, idx) => (
              <Link
                key={deal.product_id}
                to={`/products/${deal.product_id}`}
                data-reveal
                style={{ '--reveal-delay': `${(idx % 3) * 75}ms` } as React.CSSProperties}
                className="group flex flex-col justify-between rounded-2xl border border-line bg-panel p-5 shadow-[0_6px_18px_rgba(72,37,19,0.06)] transition hover:-translate-y-1 hover:border-honey hover:shadow-[0_14px_28px_rgba(72,37,19,0.12)]"
              >
                <div>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-espresso px-2 py-0.5 text-[11px] font-bold text-cream">
                      <Sparkles className="h-3 w-3" />
                      Deal Score {deal.deal_score}/100
                    </span>
                    {deal.cross_store_savings ? (
                      <span className="rounded-full border border-sage-line bg-sage-soft px-2 py-0.5 text-[11px] font-bold text-sage">
                        Save {formatINR(deal.cross_store_savings)}
                      </span>
                    ) : deal.discount_pct ? (
                      <span className="rounded-full border border-champagne bg-[#F5E6D3] px-2 py-0.5 text-[11px] font-bold text-coffee">
                        -{deal.discount_pct.toFixed(0)}% MRP
                      </span>
                    ) : null}
                  </div>
                  <div className="flex gap-3">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-canvas">
                      {deal.image_url ? (
                        <img src={deal.image_url} alt={deal.canonical_name} className="h-full w-full object-contain" />
                      ) : (
                        <Tag className="h-5 w-5 text-copy" />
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
                            className="rounded bg-inset px-1.5 py-0.5 text-[10px] font-bold uppercase text-copy"
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="mt-4 flex items-baseline justify-between border-t border-line pt-3">
                  <div>
                    <span className="text-lg font-extrabold text-honey">{formatINR(deal.best_price)}</span>
                    {deal.mrp && deal.mrp > deal.best_price && (
                      <span className="ml-2 text-xs text-muted line-through">{formatINR(deal.mrp)}</span>
                    )}
                  </div>
                  <span className="text-xs font-semibold text-muted">on {deal.best_retailer_display}</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Dynamic Categories */}
      <section>
        <div className="mb-4 flex items-center justify-between" data-reveal>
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
            {categories.map((cat, idx) => (
              <Link
                key={cat.category}
                to={`/search?category=${encodeURIComponent(cat.category)}`}
                data-reveal
                style={{ '--reveal-delay': `${(idx % 4) * 60}ms` } as React.CSSProperties}
                className="rounded-2xl border border-line bg-panel p-4 shadow-[0_4px_14px_rgba(72,37,19,0.05)] transition hover:-translate-y-0.5 hover:border-honey hover:shadow-md"
              >
                <div className="text-sm font-bold text-paper">{cat.category}</div>
                <div className="mt-1 text-xs text-muted">{cat.product_count} canonical product(s)</div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* How It Works */}
      <section className="method-section">
        <h2 className="mb-4 text-xl font-bold text-paper" data-reveal>How PriceLens works</h2>
        <div className="method-deck">
          <article data-reveal style={{ '--reveal-delay': '0ms' } as React.CSSProperties}>
            <ToolMotif shape="globe" />
            <h3>Product matching</h3>
            <p>PriceLens checks the brand, model, storage, and pack size before comparing listings. A 128 GB phone and its 256 GB version stay separate.</p>
          </article>
          <article data-reveal style={{ '--reveal-delay': '80ms' } as React.CSSProperties}>
            <ToolMotif shape="stack" />
            <h3>Price history</h3>
            <p>Each verified price gets a timestamp and a source. Open a product to follow its price across stores and see what it cost before today.</p>
          </article>
          <article data-reveal style={{ '--reveal-delay': '160ms' } as React.CSSProperties}>
            <ToolMotif shape="wave" />
            <h3>Price forecasts</h3>
            <p>PriceLens tests its forecasts against observed prices. Buy or wait advice appears when there is enough history to support it.</p>
          </article>
        </div>
      </section>

      {/* Why PriceLens */}
      <section aria-labelledby="why-pricelens-title">
        <div className="mb-4" data-reveal>
          <h2 id="why-pricelens-title" className="text-xl font-bold text-paper">Why PriceLens</h2>
          <p className="text-sm text-muted">Built for transparent, noise-free shopping decisions across Indian retailers.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <div
            data-reveal
            style={{ '--reveal-delay': '0ms' } as React.CSSProperties}
            className="rounded-2xl border border-line bg-panel p-6 shadow-[0_6px_18px_rgba(72,37,19,0.06)] transition hover:-translate-y-1 hover:border-honey"
          >
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-honey">01 · Honest Data</div>
            <h3 className="text-lg font-bold text-paper">Zero fabricated history</h3>
            <p className="mt-2 text-sm text-muted">Every chart point and deal score comes strictly from stored observations and live retailer responses.</p>
          </div>
          <div
            data-reveal
            style={{ '--reveal-delay': '80ms' } as React.CSSProperties}
            className="rounded-2xl border border-line bg-inset p-6 shadow-[0_6px_18px_rgba(72,37,19,0.06)] transition hover:-translate-y-1 hover:border-honey"
          >
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-coffee">02 · Precision</div>
            <h3 className="text-lg font-bold text-paper">Variant-exact matching</h3>
            <p className="mt-2 text-sm text-muted">Storage capacities, pack sizes, and accessories are separated automatically so comparisons stay accurate.</p>
          </div>
          <div
            data-reveal
            style={{ '--reveal-delay': '160ms' } as React.CSSProperties}
            className="rounded-2xl border border-sage-line bg-sage-soft p-6 shadow-[0_6px_18px_rgba(72,37,19,0.06)] transition hover:-translate-y-1 hover:border-sage"
          >
            <div className="mb-2 text-xs font-bold uppercase tracking-wider text-sage">03 · Guidance</div>
            <h3 className="text-lg font-bold text-paper">Conservative Buy / Wait</h3>
            <p className="mt-2 text-sm text-muted">Forecasts and fake-discount checks only recommend buying when verified price history supports it.</p>
          </div>
        </div>
      </section>

      <footer className="site-footer" data-reveal>
        <div className="site-footer-inner">
          <div className="wordmark">
            <span className="lens-mark" aria-hidden="true"><i /><i /><i /></span>
            <span>PriceLens</span><small>India</small>
          </div>
          <nav className="site-footer-links" aria-label="Footer navigation">
            <Link to="/deals">Hot Deals</Link>
            <Link to="/search">Compare</Link>
            <Link to="/spend-lens">Spend Lens</Link>
            <Link to="/dashboard">Watchlist</Link>
            <Link to="/integrations">API Status</Link>
            <Link to="/methodology">Methodology</Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}
