import {
  Bell,
  Coins,
  Flame,
  LineChart,
  LogOut,
  Search,
  Server,
  ShieldCheck,
  User,
  Wallet,
} from 'lucide-react'
import React, { useEffect, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { api } from '../services/api'

export function Navbar() {
  const { user, unreadAlerts, logout } = useAuth()
  const navigate = useNavigate()
  const [navQuery, setNavQuery] = useState('')
  const [availableCredits, setAvailableCredits] = useState<number | null>(null)

  useEffect(() => {
    let active = true
    if (typeof api.getCredits !== 'function') return
    api
      .getCredits()
      .then((res) => {
        if (!active || !res.configured || !res.credits) return
        const creds = res.credits as { summary?: { total_available?: number }; total_available?: number }
        const val = creds.summary?.total_available ?? creds.total_available
        if (typeof val === 'number') setAvailableCredits(val)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `px-2.5 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
      isActive ? 'bg-emerald-50 text-emerald-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`

  const handleNavSearch = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = navQuery.trim()
    navigate(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/search')
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <Link to="/" className="flex shrink-0 items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-sm">
            <LineChart className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-1">
              <span className="text-lg font-extrabold tracking-tight text-slate-900">PriceLens</span>
              <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                INDIA
              </span>
            </div>
            <div className="hidden text-[10px] font-medium text-slate-400 sm:block">
              Price Graph • Deal Finder • Spend Lens
            </div>
          </div>
        </Link>

        <form onSubmit={handleNavSearch} className="hidden max-w-xs flex-1 lg:flex">
          <div className="relative w-full">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={navQuery}
              onChange={(e) => setNavQuery(e.target.value)}
              placeholder="Instant local search (0 credits)..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
            />
          </div>
        </form>

        <nav className="hidden items-center gap-0.5 md:flex">
          <NavLink to="/" className={navLinkClass}>
            Home
          </NavLink>
          <NavLink to="/deals" className={navLinkClass}>
            <span className="inline-flex items-center gap-1">
              <Flame className="h-3.5 w-3.5 text-orange-500" />
              Hot Deals
            </span>
          </NavLink>
          <NavLink to="/search" className={navLinkClass}>
            <span className="inline-flex items-center gap-1">
              <Search className="h-3.5 w-3.5" />
              Compare
            </span>
          </NavLink>
          <NavLink to="/spend-lens" className={navLinkClass}>
            <span className="inline-flex items-center gap-1">
              <Wallet className="h-3.5 w-3.5 text-emerald-600" />
              Spend Lens
            </span>
          </NavLink>
          <NavLink to="/dashboard" className={navLinkClass}>
            <span className="inline-flex items-center gap-1">
              <Bell className="h-3.5 w-3.5" />
              Watchlist
              {unreadAlerts > 0 && (
                <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {unreadAlerts}
                </span>
              )}
            </span>
          </NavLink>
          <NavLink to="/integrations" className={navLinkClass}>
            <span className="inline-flex items-center gap-1">
              <Server className="h-3.5 w-3.5" />
              APIs
            </span>
          </NavLink>
          <NavLink to="/methodology" className={navLinkClass}>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5" />
              ML
            </span>
          </NavLink>
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          {availableCredits !== null && (
            <Link
              to="/integrations"
              title="Remaining QuickCommerceAPI credits (0 credits to check)"
              className="hidden items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100 sm:inline-flex"
            >
              <Coins className="h-3.5 w-3.5 text-emerald-600" />
              {availableCredits} Credits
            </Link>
          )}
          {user ? (
            <>
              <Link
                to="/dashboard"
                className="hidden items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:inline-flex"
              >
                <User className="h-3.5 w-3.5 text-slate-500" />
                {user.name}
              </Link>
              <button
                type="button"
                onClick={() => {
                  logout()
                  navigate('/')
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                <LogOut className="h-3.5 w-3.5" />
                Logout
              </button>
            </>
          ) : (
            <Link
              to="/auth"
              className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700"
            >
              Sign In
            </Link>
          )}
        </div>
      </div>

      {/* Responsive mobile nav strip */}
      <nav className="flex items-center gap-1 overflow-x-auto border-t border-slate-100 px-4 py-1.5 md:hidden">
        <NavLink to="/" className={navLinkClass}>
          Home
        </NavLink>
        <NavLink to="/deals" className={navLinkClass}>
          Hot Deals
        </NavLink>
        <NavLink to="/search" className={navLinkClass}>
          Compare
        </NavLink>
        <NavLink to="/spend-lens" className={navLinkClass}>
          Spend Lens
        </NavLink>
        <NavLink to="/dashboard" className={navLinkClass}>
          Watchlist
        </NavLink>
        <NavLink to="/integrations" className={navLinkClass}>
          APIs
        </NavLink>
        <NavLink to="/methodology" className={navLinkClass}>
          ML
        </NavLink>
      </nav>
    </header>
  )
}
