import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, X } from 'lucide-react'
import { isAxiosError } from 'axios'
import { useAuth } from '../context/AuthContext'
import './auth.css'

const choices = [
  { mode: 'register', label: 'Sign up', help: 'Use your full name, email address and a password of at least 6 characters.' },
  { mode: 'login', label: 'Sign in', help: 'Use the email and password you chose when you signed up for PriceLens.' },
] as const

type Mode = typeof choices[number]['mode']

export function AuthPage() {
  const [mode, setMode] = useState<Mode | null>(null)
  const [email, setEmail] = useState('')
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const { login, register } = useAuth()
  const navigate = useNavigate()
  const watchProductId = useLocation().state?.watchProductId
  const signingUp = mode === 'register'
  const title = signingUp ? 'Sign up' : 'Sign in'

  useEffect(() => {
    if (!mode || !dialog.current) return
    if (!dialog.current.open) dialog.current.showModal()
    dialog.current.querySelector('input')?.focus()
  }, [mode])

  function choose(next: Mode) {
    setError('')
    setVisible(false)
    setMode(next)
  }

  function closeDialog() {
    if (submitting) return
    dialog.current?.close()
    setMode(null)
    setEmail('')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting || !mode) return
    const fields = new FormData(event.currentTarget)
    const name = String(fields.get('name') ?? '').trim()
    const password = String(fields.get('password'))
    if (signingUp && name.length < 2) {
      setError('Enter at least two characters for your name.')
      return
    }
    setError('')
    setSubmitting(true)
    try {
      if (signingUp) await register(name, email.trim(), password)
      else await login(email.trim(), password)
      navigate(Number.isInteger(watchProductId) ? `/products/${watchProductId}#watch-price` : '/dashboard')
    } catch (err) {
      const detail = isAxiosError(err) ? err.response?.data?.detail : undefined
      setError(typeof detail === 'string' ? detail : 'Please check your details and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="auth-page" aria-label="PriceLens account">
      <h1 className="sr-only">Sign in or sign up</h1>
      {choices.map(choice => (
        <div className={`auth-choice auth-${choice.mode}`} key={choice.mode}>
          <button type="button" className="auth-launch" aria-haspopup="dialog" onClick={() => choose(choice.mode)}>
            <span>{choice.label}</span>
          </button>
          <details className="auth-help">
            <summary>Need help?</summary>
            <p>{choice.help}</p>
          </details>
        </div>
      ))}

      <dialog
        className="auth-dialog"
        ref={dialog}
        aria-labelledby="auth-heading"
        onCancel={event => {
          event.preventDefault()
          closeDialog()
        }}
        onClick={event => { if (event.target === event.currentTarget) closeDialog() }}
      >
        {mode && (
          <form key={mode} onSubmit={handleSubmit} aria-busy={submitting}>
            <div className="auth-heading">
              <h2 id="auth-heading">{title}</h2>
              <button type="button" aria-label="Close" disabled={submitting} onClick={closeDialog}>
                <X size={22} />
              </button>
            </div>
            {signingUp && (
              <label>
                Full name
                <input name="name" autoComplete="name" placeholder="Your full name" required minLength={2} maxLength={120} />
              </label>
            )}
            <label>
              Email
              <input type="email" name="email" autoComplete="email" placeholder="you@example.com" required
                value={email} onChange={event => setEmail(event.target.value)} />
            </label>
            <div>
              <label htmlFor="auth-password">Password</label>
              <div className="auth-password">
                <input id="auth-password" name="password" type={visible ? 'text' : 'password'} required
                  autoComplete={signingUp ? 'new-password' : 'current-password'}
                  minLength={signingUp ? 6 : 1} maxLength={signingUp ? 128 : undefined}
                  placeholder={signingUp ? 'At least 6 characters' : 'Enter your password'} />
                <button type="button" aria-label={visible ? 'Hide password' : 'Show password'}
                  onClick={() => setVisible(value => !value)}>
                  {visible ? <EyeOff size={22} /> : <Eye size={22} />}
                </button>
              </div>
            </div>
            {error && <p role="alert">{error}</p>}
            <button className="auth-submit" type="submit" disabled={submitting}>
              {submitting ? 'Please wait…' : title}
            </button>
            <p className="auth-switch">
              {signingUp ? 'Already have an account?' : 'Don’t have an account?'}{' '}
              <button type="button" disabled={submitting} onClick={() => choose(signingUp ? 'login' : 'register')}>
                {signingUp ? 'Sign in' : 'Sign up'}
              </button>
            </p>
          </form>
        )}
      </dialog>
    </section>
  )
}
