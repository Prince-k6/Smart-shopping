import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export function AuthPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const { login, register } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      if (mode === 'login') {
        await login(email, password)
      } else {
        await register(name, email, password)
      }
      navigate('/dashboard')
    } catch (err: unknown) {
      const response = (err as { response?: { status?: number; data?: { detail?: unknown } } })?.response
      const detail = response?.data?.detail
      if (typeof detail === 'string' && detail.trim()) {
        setError(detail)
      } else if (Array.isArray(detail) && detail.length > 0) {
        const firstMsg = (detail[0] as { msg?: string })?.msg
        setError(firstMsg || 'Please check your input and try again.')
      } else if (!response || response.status === 502 || response.status === 503 || response.status === 504) {
        setError('Cannot reach the backend server. Make sure it is running on http://127.0.0.1:8000.')
      } else {
        setError('Authentication failed.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-md py-10">
      <h1 className="mb-5">{mode === 'login' ? 'Sign in' : 'Create an account'}</h1>
      <div className="rounded-2xl border border-line bg-panel p-8 shadow-sm">
        <div className="mb-6 grid grid-cols-2 rounded-xl bg-inset p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login')
              setError(null)
            }}
            className={`rounded-lg py-2 text-sm font-semibold ${
              mode === 'login' ? 'bg-panel text-paper shadow-sm' : 'text-copy'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register')
              setError(null)
            }}
            className={`rounded-lg py-2 text-sm font-semibold ${
              mode === 'register' ? 'bg-panel text-paper shadow-sm' : 'text-copy'
            }`}
          >
            Register
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-semibold text-copy">Full Name</label>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-line px-3 py-2.5 text-sm"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-copy">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-xl border border-line px-3 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-copy">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-line px-3 py-2.5 text-sm"
            />
          </div>

          {error && <p className="rounded-lg border border-[#DFB5AA] bg-[#F8E2DC] p-3 text-xs font-medium text-[#7D2B1D]">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-espresso py-2.5 text-sm font-semibold text-cream hover:bg-coffee disabled:opacity-50"
          >
            {submitting ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  )
}
