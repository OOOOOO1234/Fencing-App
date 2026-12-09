import { useState, type FormEvent } from 'react'
import { logIn, signUp } from './lib/sync'

interface AccountPageProps {
  onSignedIn: () => void
}

export function AccountPage({ onSignedIn }: AccountPageProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const signingUp = mode === 'signup'

  function switchMode(next: 'login' | 'signup') {
    setMode(next)
    setError(null)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    const normalized = email.trim().toLowerCase()
    if (!normalized.includes('@')) {
      setError('Enter a valid email address.')
      return
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    if (signingUp && password !== confirm) {
      setError('Passwords do not match.')
      return
    }
    setBusy(true)
    try {
      await (signingUp ? signUp : logIn)(normalized, password)
      onSignedIn()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="auth-panel" aria-labelledby="auth-title">
      <div className="auth-tabs" role="tablist" aria-label="Account">
        {(['login', 'signup'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={mode === tab}
            className={mode === tab ? 'auth-tab auth-tab-on' : 'auth-tab'}
            onClick={() => switchMode(tab)}
          >
            {tab === 'login' ? 'Log in' : 'Create account'}
          </button>
        ))}
      </div>

      <h2 id="auth-title" className="auth-title">
        {signingUp ? 'Create your account' : 'Welcome back'}
      </h2>
      <p className="auth-lede">
        {signingUp
          ? 'Use your email to save your bouts and stats across devices. Videos stay on this device and are never uploaded.'
          : 'Log in with your email to open your account bouts on this device.'}
      </p>

      <form className="auth-form" onSubmit={(e) => void submit(e)}>
        <label className="auth-field">
          <span>Email</span>
          <input
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@club.com"
          />
        </label>

        <label className="auth-field">
          <span>Password</span>
          <input
            type="password"
            name="password"
            autoComplete={signingUp ? 'new-password' : 'current-password'}
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="At least 8 characters"
          />
        </label>

        {signingUp ? (
          <label className="auth-field">
            <span>Confirm password</span>
            <input
              type="password"
              name="confirm"
              autoComplete="new-password"
              required
              minLength={8}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </label>
        ) : null}

        {error ? (
          <p className="auth-error" role="alert">
            {error}
          </p>
        ) : null}

        <button type="submit" className="auth-submit" disabled={busy}>
          {busy ? 'Working…' : signingUp ? 'Create account' : 'Log in'}
        </button>
      </form>

      <p className="auth-switch">
        {signingUp ? 'Already have an account? ' : 'New here? '}
        <button type="button" className="text-btn" onClick={() => switchMode(signingUp ? 'login' : 'signup')}>
          {signingUp ? 'Log in' : 'Create an account'}
        </button>
      </p>
    </section>
  )
}
