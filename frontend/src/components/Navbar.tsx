import { ArrowRight, ArrowUpRight, Coins, Menu, Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { api } from '../services/api'

const destinations = [
  ['/home', 'Home'],
  ['/deals', 'Hot Deals'],
  ['/search', 'Compare'],
  ['/spend-lens', 'Spend Lens'],
  ['/dashboard', 'Watchlist'],
  ['/integrations', 'APIs'],
  ['/methodology', 'ML'],
]


export function Navbar() {
  const { user, unreadAlerts, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [navQuery, setNavQuery] = useState('')
  const [panel, setPanel] = useState<'search' | 'menu' | null>(null)
  const [availableCredits, setAvailableCredits] = useState<number | null>(null)
  const header = useRef<HTMLElement>(null)
  const searchToggle = useRef<HTMLButtonElement>(null)
  const menuToggle = useRef<HTMLButtonElement>(null)

  useEffect(() => setPanel(null), [location.key])

  useEffect(() => {
    if (!panel) return
    const closeOutside = (event: Event) => {
      if (event.target instanceof Node && !header.current?.contains(event.target)) setPanel(null)
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('focusin', closeOutside)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('focusin', closeOutside)
    }
  }, [panel])

  useEffect(() => {
    let active = true
    if (typeof api.getCredits !== 'function') return
    const refreshCredits = () => api.getCredits().then((res) => {
      if (!active || !res.configured || !res.credits) return
      const credits = res.credits as { summary?: { total_available?: number }; total_available?: number }
      const value = credits.summary?.total_available ?? credits.total_available
      if (typeof value === 'number') setAvailableCredits(value)
    }).catch(() => {})
    refreshCredits()
    const interval = window.setInterval(refreshCredits, 30000)
    window.addEventListener('pricelens:credits-changed', refreshCredits)
    return () => {
      active = false
      window.clearInterval(interval)
      window.removeEventListener('pricelens:credits-changed', refreshCredits)
    }
  }, [])

  return (
    <header ref={header} className="masthead" onKeyDown={(event) => {
      if (event.key === 'Escape' && panel) {
        (panel === 'menu' ? menuToggle : searchToggle).current?.focus()
        setPanel(null)
      }
    }}>
      <div className="masthead-inner">
        <Link className="wordmark" to="/" aria-label="PriceLens introduction">
          <span className="lens-mark" aria-hidden="true"><i /><i /><i /></span>
          <span>PriceLens</span><small>India</small>
        </Link>
        <nav id="main-navigation" aria-label="Main navigation" className={panel === 'menu' ? 'main-nav is-open' : 'main-nav'}>
          {destinations.map(([path, name]) => (
            <NavLink key={path} to={path} end onClick={() => setPanel(null)}>
              {name}{path === '/dashboard' && unreadAlerts > 0 && <b className="alert-count">{unreadAlerts}</b>}
            </NavLink>
          ))}
        </nav>
        <div className="masthead-actions">
          {availableCredits !== null && <Link to="/integrations" className="credits-link" title="Remaining API credits"><Coins size={14} /> {availableCredits}</Link>}
          <button type="button" className="round-action" aria-label="Search catalog" aria-expanded={panel === 'search'} aria-controls="nav-search" ref={searchToggle}
            onClick={() => setPanel(panel === 'search' ? null : 'search')}>
            {panel === 'search' ? <X size={17} /> : <Search size={17} />}
          </button>
          {user ? <>
            <Link className="account-name" to="/dashboard">{user.name}</Link>
            <button className="account-action" onClick={() => { logout(); navigate('/home') }}>Logout</button>
          </> : location.pathname !== '/auth' && (
            <Link className="account-action whitespace-nowrap" to="/auth">
              Register <ArrowUpRight size={15} />
            </Link>
          )}
          <button type="button" className="round-action menu-toggle" aria-controls="main-navigation" aria-expanded={panel === 'menu'}
            aria-label={panel === 'menu' ? 'Close navigation' : 'Open navigation'} ref={menuToggle}
            onClick={() => setPanel(panel === 'menu' ? null : 'menu')}>
            {panel === 'menu' ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
        {panel === 'search' && <form id="nav-search" className="nav-search" role="search" onSubmit={event => {
          event.preventDefault()
          const term = navQuery.trim()
          navigate(term ? `/search?q=${encodeURIComponent(term)}&live=auto` : '/search')
          setNavQuery('')
        }}>
          <Search size={18} aria-hidden="true" />
          <input autoFocus name="q" type="search" value={navQuery} onChange={(e) => setNavQuery(e.target.value)}
            aria-label="Search products" placeholder="Search products…" />
          <button type="submit" title="Search the catalog, then Amazon on a miss (up to 1 credit)" aria-label="Submit catalog search"><ArrowRight size={20} /></button>
        </form>}
      </div>

    </header>
  )
}
