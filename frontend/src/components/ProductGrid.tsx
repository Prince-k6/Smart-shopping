import { Heart, Package } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { api, type HotDealItem, type ProductSummary } from '../services/api'
import { formatINR } from './StatusBadge'
import './product-grid.css'

type Item = ProductSummary | HotDealItem

function ProductImage({ src }: { src: string | null }) {
  const [failed, setFailed] = useState<string>()
  return (
    <div className="product-media" aria-hidden="true">
      {src && src !== failed
        ? <img loading="lazy" src={src} alt="" onError={() => setFailed(src)} />
        : <Package size={48} strokeWidth={1} />}
    </div>
  )
}

function ProductCard({ item, targetPrice }: { item: Item; targetPrice?: number }) {
  const watched = targetPrice !== undefined
  const deal = 'product_id' in item
  const id = deal ? item.product_id : item.id
  const price = deal ? item.best_price : item.lowest_current_price
  const retailer = deal ? item.best_retailer_display : item.cheapest_retailer
  const productUrl = `/products/${id}`
  const name = item.canonical_name
  const watchLabel = watched ? 'Edit price alert' : 'Add to watchlist'
  const details = deal
    ? [`Deal score ${item.deal_score}/100`, item.verdict, ...item.retailers]
    : [item.category, item.brand, item.variant, `${item.observation_count} price observations`]

  return (
    <article className="product-card">
      <Link to={productUrl} className="product-link" title={name}>
        <ProductImage src={item.image_url} />
        <div className="product-caption">
          <h3>{name}</h3>
          <span className="product-price">{formatINR(price)}</span>
        </div>
        <div className="product-meta">
          <span>{retailer}</span>
          {deal && item.mrp && item.mrp > item.best_price ? <s>{formatINR(item.mrp)}</s> : null}
          {deal && item.cross_store_savings && item.cross_store_savings > 0 ? (
            <strong>Save {formatINR(item.cross_store_savings)}</strong>
          ) : deal && item.discount_pct && item.discount_pct > 0 ? (
            <strong>{Math.round(item.discount_pct)}% off</strong>
          ) : item.offer_count > 1 ? (
            <span>{item.offer_count} offers</span>
          ) : null}
        </div>
        <span className="product-preview">
          <span>{details.filter(Boolean).join(' · ')}</span>
          View price graph ↗
        </span>
      </Link>
      <Link className={watched ? 'product-heart is-watched' : 'product-heart'}
        to={productUrl + '#watch-price'} state={{ targetPrice }} title={watchLabel} aria-label={`${watchLabel} for ${name}`}>
        <Heart size={19} strokeWidth={1.6} fill={watched ? 'currentColor' : 'none'} />
      </Link>
    </article>
  )
}

export function ProductGrid({ items }: { items: Item[] }) {
  const { user } = useAuth()
  const [watched, setWatched] = useState(new Map<number, number>())

  useEffect(() => {
    let active = true
    if (user) {
      api.getWatchlist().then(entries => {
        if (active) setWatched(new Map(entries.map(entry => [entry.product_id, entry.target_price])))
      }).catch(() => {})
    }
    return () => { active = false }
  }, [user])

  return (
    <div className="product-grid">
      {items.map(item => {
        const id = 'product_id' in item ? item.product_id : item.id
        return <ProductCard key={id} item={item} targetPrice={user ? watched.get(id) : undefined} />
      })}
    </div>
  )
}

export function ProductGridLoading() {
  return (
    <div className="product-grid" role="status" aria-label="Loading products">
      {[1, 2, 3, 4].map(i => <div key={i} className="product-media animate-pulse" />)}
    </div>
  )
}
