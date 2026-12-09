import { useState, type FormEvent } from 'react'
import { logIn, signUp } from './lib/sync'

interface AccountPageProps {
  onSignedIn: () => void
}

export function AccountPage({ onSignedIn }: AccountPageProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const signingUp = mode === 'signup'

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await (signingUp ? signUp : logIn)(email.trim(), password)
      onSignedIn()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="history" aria-labelledby="account-title">
      <div className="history-head">
        <h2 id="account-title">{signingUp ? 'Create account' : 'Log in'}</h2>
        <p>
          Optional. Your bouts and stats sync to every device you log in on. Videos stay on this
          device and are never uploaded.
        </p>
      </div>

      <form className="account-form" onSubmit={(e) => void submit(e)}>
        <label>
          <span>Email</span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          <span>Password</span>
          <input
            type="password"
            required
            minLength={8}
            autoComplete={signingUp ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error ? (
          <p className="status-line" role="alert">
            {error}
          </p>
        ) : null}
        <div className="analyze-row">
          <button type="submit" className="analyze" disabled={busy}>
            {busy ? 'Working…' : signingUp ? 'Sign up' : 'Log in'}
          </button>
          <button
            type="button"
            className="text-btn"
            onClick={() => {
              setMode(signingUp ? 'login' : 'signup')
              setError(null)
            }}
          >
            {signingUp ? 'Have an account? Log in' : 'New here? Create an account'}
          </button>
        </div>
      </form>
    </section>
  )
}
