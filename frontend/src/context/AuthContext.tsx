import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api, UserOut } from '../services/api'

interface AuthContextValue {
  user: UserOut | null
  token: string | null
  loading: boolean
  unreadAlerts: number
  refreshAlertsCount: () => Promise<void>
  login: (email: string, password: string) => Promise<void>
  register: (name: string, email: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

const safeGetToken = () =>
  typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function'
    ? localStorage.getItem('pricelens_token')
    : null

const safeSetToken = (val: string) => {
  if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
    localStorage.setItem('pricelens_token', val)
  }
}

const safeRemoveToken = () => {
  if (typeof localStorage !== 'undefined' && typeof localStorage.removeItem === 'function') {
    localStorage.removeItem('pricelens_token')
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(() => safeGetToken())
  const [user, setUser] = useState<UserOut | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const [unreadAlerts, setUnreadAlerts] = useState<number>(0)

  const refreshAlertsCount = useCallback(async () => {
    if (!safeGetToken()) {
      setUnreadAlerts(0)
      return
    }
    try {
      const unread = await api.getAlerts(true)
      setUnreadAlerts(unread.length)
    } catch {
      setUnreadAlerts(0)
    }
  }, [])

  useEffect(() => {
    let active = true
    async function loadUser() {
      if (!token) {
        if (active) {
          setUser(null)
          setLoading(false)
        }
        return
      }
      try {
        const profile = await api.getProfile()
        if (active) {
          setUser(profile)
          await refreshAlertsCount()
        }
      } catch {
        safeRemoveToken()
        if (active) {
          setToken(null)
          setUser(null)
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    loadUser()
    return () => {
      active = false
    }
  }, [token, refreshAlertsCount])

  const login = async (email: string, password: string) => {
    const res = await api.login(email, password)
    safeSetToken(res.access_token)
    setToken(res.access_token)
    setUser(res.user)
    await refreshAlertsCount()
  }

  const register = async (name: string, email: string, password: string) => {
    const res = await api.register(name, email, password)
    safeSetToken(res.access_token)
    setToken(res.access_token)
    setUser(res.user)
    await refreshAlertsCount()
  }

  const logout = () => {
    safeRemoveToken()
    setToken(null)
    setUser(null)
    setUnreadAlerts(0)
  }

  return (
    <AuthContext.Provider
      value={{ user, token, loading, unreadAlerts, refreshAlertsCount, login, register, logout }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
