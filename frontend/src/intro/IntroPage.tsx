import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowRight, ArrowUpRight, Bell, Flame, Layers, Wallet } from 'lucide-react'
import { paintScene } from './particles'
import './intro.css'

const sections = [
  { id: 'opening', label: 'Intro' },
  { id: 'features', label: 'Features' },
  { id: 'gallery', label: 'Gallery' },
  { id: 'about', label: 'About' },
]

const features = [
  { name: 'Hot Deals', to: '/deals', icon: Flame, copy: 'Find price drops and see how today’s offers compare with recorded prices.', photo: 'headphones', alt: 'Champagne over-ear headphones on a gold background' },
  { name: 'Compare Deals', to: '/search', icon: Layers, copy: 'Match the same model across stores and compare its price and availability.', photo: 'camera', alt: 'Silver rangefinder camera on a powder-blue background' },
  { name: 'Spend Lens', to: '/spend-lens', icon: Wallet, copy: 'Review your purchases, monthly spending, and savings in one place.', photo: 'spending', alt: 'A silver calculator and a paper receipt on a plum surface' },
  { name: 'Watchlist', to: '/dashboard', icon: Bell, copy: 'Save a product, set your target price, and follow its next price drop.', photo: 'watch', alt: 'A silver wristwatch against a deep green studio backdrop' },
]

const limit = (n: number, low = 0, high = 1) => Math.min(high, Math.max(low, n))
const number = (index: number) => String(index + 1).padStart(2, '0')

export function IntroPage() {
  const root = useRef<HTMLElement>(null)
  const [current, setCurrent] = useState({ scene: 0, feature: 0, photo: 0 })
  const [flat, setFlat] = useState(false)

  useEffect(() => {
    if (!root.current) return
    const media = window.matchMedia('(prefers-reduced-motion: reduce), (max-height: 500px)')
    const scenes = Array.from(root.current.querySelectorAll<HTMLElement>('.tour-scene')).map(section => ({
      section,
      stage: section.querySelector<HTMLElement>('.tour-stage')!,
      layers: Array.from(section.querySelectorAll<HTMLElement>('[data-layer]')),
      canvas: section.querySelector('canvas'),
    }))
    let frame = 0
    function draw() {
      frame = 0
      const viewport = window.innerHeight
      const simple = media.matches
      let active = 0, feature = 0, photo = 0
      scenes.forEach(({ section, stage, canvas, layers }, index) => {
        const rect = section.getBoundingClientRect()
        if (rect.top <= viewport * .45) active = index
        if (rect.bottom < 0 || rect.top > viewport) return
        const travel = rect.height - stage.offsetHeight
        const p = simple ? 0 : limit(-rect.top / Math.max(1, travel))
        const step = p * (features.length - 1)
        if (index === 1) feature = Math.round(step)
        if (index === 2) photo = Math.round(step)
        stage.style.setProperty('--tour-progress', String(p))
        if (canvas) paintScene(canvas, section.id, section.id === 'about'
          ? simple ? .5 : limit((viewport - rect.top) / viewport) * .5 + p * .5 : p)
        if (simple) return
        layers.forEach((element, i) => {
          const delta = i - step
          const distance = Math.abs(delta)
          if (index === 1) {
            const shift = Math.sin(limit(delta, -1.48, 1.48) * 1.04) * Math.min(stage.clientWidth * .39, 522)
            const size = Math.max(.55, 1 - distance * .29)
            element.style.transform = `translate(-50%, -50%) translate(${shift}px, ${-distance * 18}px) perspective(800px) rotateY(${limit(-delta * 25, -48, 48)}deg) scale(${size})`
            element.style.opacity = String(limit(1 - distance * .61))
          } else {
            const depth = limit(delta, -1, 3)
            const direction = i % 2 === 0 ? -1 : 1
            const slide = direction * Math.sin(depth * 1.4) * 60
            const zoom = depth > 0 ? 1 / (1 + depth * 1.6) : 1 - depth * .9
            element.style.transform = `translate(-50%, -50%) translate(${slide}%, ${-depth * 24}%) perspective(900px) rotateY(${direction * depth * 18}deg) scale(${zoom})`
            element.style.opacity = String(depth < 0 ? limit(1 + delta * 1.55) : limit(1 - depth * .34))
          }
          element.style.zIndex = String(index === 1 ? 10 - Math.round(distance * 3) : 10 - i)
          element.style.pointerEvents = Number(element.style.opacity) < .18 ? 'none' : 'auto'
        })
      })
      setFlat(simple)
      setCurrent(last => last.scene === active && last.feature === feature && last.photo === photo
        ? last : { scene: active, feature, photo })
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(draw)
    }
    draw()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    media.addEventListener('change', schedule)
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      media.removeEventListener('change', schedule)
      cancelAnimationFrame(frame)
    }
  }, [])

  function selectItem(id: 'features' | 'gallery', index: number) {
    const section = document.getElementById(id)
    const stage = section?.querySelector<HTMLElement>('.tour-stage')
    if (!section || !stage) return
    const travel = section.offsetHeight - stage.offsetHeight
    window.scrollTo({ top: window.scrollY + section.getBoundingClientRect().top + travel * index / (features.length - 1), behavior: 'smooth' })
  }

  function featureSelectors(selected: number) {
    return <div className="tour-selectors" role="group" aria-label="Choose a feature">
      {features.map((item, i) => <button type="button" key={item.name} aria-label={`Show ${item.name}`}
        aria-pressed={selected === i} onClick={() => selectItem('features', i)}>{number(i)}</button>)}
    </div>
  }

  return (
    <main className="tour" ref={root}>
      <header className="tour-header">
        <a className="tour-signature" href="#opening" aria-label="PriceLens introduction">
          <span className="lens-mark" aria-hidden="true"><i /><i /><i /></span>
          <span>PriceLens</span>
        </a>
        <nav className="tour-nav" aria-label="Tour sections">
          {sections.map(({id, label}, i) => <a href={`#${id}`} key={id}
            onClick={event => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
              // Resolve the section after native fragment navigation interrupts a moving card.
              requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: 'instant' }))
            }} aria-current={current.scene === i ? 'location' : undefined}>{label}</a>)}
        </nav>
        <Link className="tour-enter" to="/home">Enter site <ArrowUpRight size={15} /></Link>
      </header>

      <section id="opening" className="tour-scene tour-opening" aria-labelledby="tour-title">
        <div className="tour-stage opening-stage">
          <div className="opening-optic" aria-hidden="true">
            <div className="optic-barrel"><div className="optic-glass" /></div>
          </div>
          <div className="tour-stars" aria-hidden="true" />
          <div className="title-lockup">
            <h1 id="tour-title"><span>Price</span><span>Lens</span><sup>India</sup></h1>
            <p>See the price. Know its worth.</p>
          </div>
          <div className="tour-launch">
            <a href="#features" className="tour-start"><span>Start the journey</span><ArrowDown size={15} /></a>
          </div>
        </div>
      </section>

      <section id="features" className="tour-scene tour-features" aria-labelledby="tour-tools-title">
        <div className="tour-stage feature-stage">
          <div className="tour-stars" aria-hidden="true" />
          <h2 className="tour-scene-heading" id="tour-tools-title">Shopping tools</h2>
          <canvas className="tour-canvas headphone-cloud" aria-hidden="true" />
          <div className="feature-orbit">
            {features.map((item, i) => <Link className="orbit-card" data-layer key={item.to} to={item.to}
              tabIndex={flat || current.feature === i ? 0 : -1}>
              <div className="orbit-card-meta"><span>{number(i)} / 04</span><item.icon size={18} strokeWidth={1.4} /></div>
              <h3>{item.name}</h3><p>{item.copy}</p>
              <ArrowUpRight className="orbit-arrow" size={17} />
            </Link>)}
          </div>
          {featureSelectors(current.feature)}
        </div>
      </section>

      <section id="gallery" className="tour-scene tour-gallery" aria-labelledby="tour-gallery-title">
        <div className="tour-stage gallery-stage">
          <canvas className="tour-canvas" aria-hidden="true" />
          <div className="gallery-index">
            <h2 id="tour-gallery-title">Explore <strong>PriceLens</strong></h2>
            <div className="gallery-controls" role="group" aria-label="Choose an image">
              {features.map((item, i) => <button type="button" key={item.to}
                aria-pressed={current.photo === i} onClick={() => selectItem('gallery', i)}>
                <small>{number(i)}</small>{item.name}<ArrowRight size={16} />
              </button>)}
            </div>
          </div>
          <div className="gallery-flight">
            {features.map((item, i) => <Link className={`flight-image flight-${item.photo}`} data-layer key={item.to} to={item.to}
              tabIndex={flat || current.photo === i ? 0 : -1} aria-label={`Open ${item.name}`}>
              <img src={`/images/${item.photo}.webp`} alt={item.alt} loading="lazy" />
              <span className="flight-caption">{item.name}<ArrowUpRight size={21} /></span>
            </Link>)}
          </div>
        </div>
      </section>

      <section id="about" className="tour-scene tour-about" aria-labelledby="tour-about-title">
        <div className="tour-stage about-stage">
          <div className="tour-stars" aria-hidden="true" />
          <canvas className="tour-canvas" aria-hidden="true" />
          <div className="about-glass">
            <h2 id="tour-about-title">About PriceLens</h2>
            <p>We built PriceLens to help shoppers in India see what a good price looks like. Compare the same product across stores, follow its price history, and set an alert for the price you want.</p>
            <Link to="/home" className="tour-start"><span>Enter PriceLens</span><ArrowRight size={16} /></Link>
          </div>
        </div>
      </section>
    </main>
  )
}
