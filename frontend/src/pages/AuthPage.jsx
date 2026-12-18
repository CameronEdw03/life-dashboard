import { useState } from 'react'
import { logIn, signUp } from '../api'
import { Logo } from '../components/icons'
import ThemeToggle from '../components/ThemeToggle'
import { btnPrimaryLg, errorBox, inputLg, label } from '../lib/ui'

const MIN_PASSWORD = 8

export default function AuthPage({ onLoggedIn, notice }) {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const isSignup = mode === 'signup'

  function switchMode() {
    setMode(isSignup ? 'login' : 'signup')
    setError('')
    setPassword('')
    setConfirm('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    if (!email.trim() || !password) return setError('Enter your email and password.')
    if (isSignup) {
      if (password.length < MIN_PASSWORD) return setError(`Password must be at least ${MIN_PASSWORD} characters.`)
      if (password !== confirm) return setError('Passwords don’t match.')
    }

    setBusy(true)
    try {
      if (isSignup) await signUp(email, password)
      await logIn(email, password)
      onLoggedIn()
    } catch (err) {
      setError(err.status === 409 ? 'An account with that email already exists. Try signing in instead.' : err.message)
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-fg">
      <header className="flex h-14 items-center justify-between px-6">
        <div className="flex items-center gap-2.5">
          <Logo className="h-6 w-6" />
          <span className="text-sm font-semibold tracking-tight">Study Companion</span>
        </div>
        <ThemeToggle />
      </header>

      <main className="flex flex-1 items-center justify-center px-4 pb-24">
        <div className="w-full max-w-sm">
          <h1 className="text-2xl font-semibold tracking-tight">{isSignup ? 'Create an account' : 'Sign in'}</h1>
          <p className="mt-1.5 text-sm text-fg-muted">
            {isSignup ? 'Keep track of classes, assignments and due dates.' : 'Welcome back. Enter your details to continue.'}
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-4" noValidate>
            {notice && !error && <p className="rounded-md border border-line bg-subtle px-3 py-2 text-sm text-fg">{notice}</p>}
            {error && <p role="alert" className={errorBox}>{error}</p>}

            <div>
              <label htmlFor="email" className={label}>Email</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@school.edu"
                className={inputLg}
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="password" className={label}>Password</label>
                <button type="button" onClick={() => setShowPassword((s) => !s)} className="mb-1.5 text-xs text-fg-muted hover:text-fg">
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputLg}
              />
              {isSignup && <p className="mt-1.5 text-xs text-fg-muted">At least {MIN_PASSWORD} characters.</p>}
            </div>

            {isSignup && (
              <div>
                <label htmlFor="confirm" className={label}>Confirm password</label>
                <input
                  id="confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className={inputLg}
                />
              </div>
            )}

            <button type="submit" disabled={busy} className={`${btnPrimaryLg} w-full`}>
              {busy ? (isSignup ? 'Creating account…' : 'Signing in…') : isSignup ? 'Create account' : 'Sign in'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-fg-muted">
            {isSignup ? 'Already have an account?' : 'New here?'}{' '}
            <button type="button" onClick={switchMode} className="font-medium text-fg underline-offset-4 hover:underline">
              {isSignup ? 'Sign in' : 'Create an account'}
            </button>
          </p>
        </div>
      </main>
    </div>
  )
}
