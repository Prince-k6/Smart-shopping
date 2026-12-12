import { ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'

const collections = [
  { name: 'headphones', query: 'headphones', image: '/images/studio-audio.webp' },
  { name: 'cameras', query: 'camera', image: '/images/studio-camera.webp' },
]

export function ShopHero({ live }: { live: boolean }) {
  const [index, setIndex] = useState(0)
  const collection = collections[index]
  const move = (step: number) => setIndex(i => (i + step + collections.length) % collections.length)
  const target = `/search?q=${collection.query}${live ? '&live=auto' : ''}`

  return (
    <section className="shop-hero" aria-label="Explore PriceLens">
      <img className="studio-photo" key={collection.image} src={collection.image} alt="" />
      <div className="hero-title">
        <p>See the price. Know its worth.</p>
        <h1>PriceLens</h1>
      </div>
      <div className="hero-controls">
        <div className="hero-cut">
          <a href="#catalog-search" className="hero-jump">Explore prices <ArrowDown size={16} /></a>
        </div>
        <div className="category-switch">
          <Link to={target} aria-live="polite">Compare {collection.name} <ArrowUpRight size={16} /></Link>
          <button type="button" aria-label="Previous collection" onClick={() => move(-1)}><ArrowLeft size={18} /></button>
          <button type="button" aria-label="Next collection" onClick={() => move(1)}><ArrowRight size={18} /></button>
        </div>
      </div>
    </section>
  )
}
