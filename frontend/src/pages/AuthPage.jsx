import { useState } from 'react'
import { logIn, signUp } from '../api'

const MIN_PASSWORD = 8

const inputClass =
  'block w-full rounded-lg border border-blue-200 bg-white px-3.5 py-2.5 text-blue-950 placeholder:text-blue-300 shadow-sm transition focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-blue-800 dark:bg-blue-950 dark:text-white dark:placeholder:text-blue-400/60 dark:focus:border-blue-400 dark:focus:ring-blue-400/30'

export default function AuthPage({ onLoggedIn, notice }) {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const isSignup = mode === 'signup'

  function switchMode(next) {
    setMode(next)
    setError('')
    setPassword('')
    setConfirm('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')

    if (isSignup) {
      if (password.length < MIN_PASSWORD) {
        setError(`Password must be at least ${MIN_PASSWORD} characters.`)
        return
      }
      if (password !== confirm) {
        setError('Passwords do not match.')
        return
      }
    }

    setBusy(true)
    try {
      if (isSignup) await signUp(email, password)
      await logIn(email, password)
      onLoggedIn()
    } catch (err) {
      setError(err.status === 409 ? 'An account with that email already exists. Try signing in.' : err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="w-full max-w-md">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-blue-600 text-white shadow-lg shadow-blue-600/30 dark:bg-blue-500">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-6 w-6" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.5C10.3 5.2 8 4.5 4.5 4.5v13c3.5 0 5.8.7 7.5 2m0-13c1.7-1.3 4-2 7.5-2v13c-3.5 0-5.8.7-7.5 2m0-13v13" />
          </svg>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-blue-950 dark:text-white">
          {isSignup ? 'Create your account' : 'Welcome back'}
        </h1>
        <p className="mt-1.5 text-sm text-blue-900/60 dark:text-blue-200/70">
          {isSignup ? 'Start tracking classes, assignments and reminders.' : 'Sign in to your Study Companion.'}
        </p>
      </div>

      <div className="rounded-2xl border border-blue-100 bg-white p-6 shadow-xl shadow-blue-900/5 sm:p-8 dark:border-blue-800/60 dark:bg-blue-900/40 dark:shadow-black/20">
        <div className="mb-6 grid grid-cols-2 rounded-lg bg-blue-50 p-1 dark:bg-blue-950/60" role="tablist">
          {[
            ['login', 'Sign in'],
            ['signup', 'Sign up'],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              onClick={() => switchMode(value)}
              className={`rounded-md py-2 text-sm font-medium transition ${
                mode === value
                  ? 'bg-white text-blue-700 shadow-sm dark:bg-blue-600 dark:text-white'
                  : 'text-blue-900/60 hover:text-blue-700 dark:text-blue-200/70 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {notice && !error && (
          <p className="mb-4 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-sm text-blue-800 dark:border-blue-700 dark:bg-blue-900/60 dark:text-blue-100">
            {notice}
          </p>
        )}

        {error && (
          <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-blue-950 dark:text-blue-100">
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-blue-950 dark:text-blue-100">
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isSignup ? `At least ${MIN_PASSWORD} characters` : '••••••••'}
                className={`${inputClass} pr-16`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute inset-y-0 right-0 px-3.5 text-xs font-medium text-blue-600 hover:text-blue-800 dark:text-blue-300 dark:hover:text-white"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          {isSignup && (
            <div>
              <label htmlFor="confirm" className="mb-1.5 block text-sm font-medium text-blue-950 dark:text-blue-100">
                Confirm password
              </label>
              <input
                id="confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className={inputClass}
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busy || !email || !password}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-blue-600/25 transition hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-500 dark:hover:bg-blue-400 dark:focus-visible:ring-offset-blue-950"
          >
            {busy && (
              <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
                <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
              </svg>
            )}
            {busy ? (isSignup ? 'Creating account…' : 'Signing in…') : isSignup ? 'Create account' : 'Sign in'}
          </button>
        </form>
      </div>

      <p className="mt-6 text-center text-sm text-blue-900/60 dark:text-blue-200/70">
        {isSignup ? 'Already have an account? ' : "Don't have an account? "}
        <button
          type="button"
          onClick={() => switchMode(isSignup ? 'login' : 'signup')}
          className="font-medium text-blue-600 hover:text-blue-800 dark:text-blue-300 dark:hover:text-white"
        >
          {isSignup ? 'Sign in' : 'Sign up'}
        </button>
      </p>
    </div>
  )
}
