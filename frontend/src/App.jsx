import { useCallback, useEffect, useState } from 'react'
import { clearToken, getMe, getToken } from './api'
import ThemeToggle from './components/ThemeToggle'
import AuthPage from './pages/AuthPage'
import HomePage from './pages/HomePage'

export default function App() {
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(() => Boolean(getToken()))
  const [notice, setNotice] = useState('')

  const loadUser = useCallback(async () => {
    try {
      setUser(await getMe())
      setNotice('')
    } catch (err) {
      // Only a 401 means the token is bad; if the API is just down, keep the token for next time
      if (err.status === 401) clearToken()
      else setNotice(err.message)
      setUser(null)
    } finally {
      setChecking(false)
    }
  }, [])

  // A token saved from an earlier visit may still be valid; ask the API who it belongs to
  useEffect(() => {
    if (getToken()) loadUser()
  }, [loadUser])

  const signOut = useCallback(() => {
    clearToken()
    setUser(null)
  }, [])

  const sessionExpired = useCallback(() => {
    signOut()
    setNotice('Your session expired. Please sign in again.')
  }, [signOut])

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-b from-blue-50 to-white text-blue-950 transition-colors dark:from-blue-950 dark:to-slate-950 dark:text-white">
      <header className="flex items-center justify-between px-6 py-4">
        <span className="text-sm font-semibold tracking-tight text-blue-700 dark:text-blue-300">Study Companion</span>
        <div className="flex items-center gap-3">
          {user && (
            <button
              type="button"
              onClick={signOut}
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-100 dark:text-blue-200 dark:hover:bg-blue-900"
            >
              Sign out
            </button>
          )}
          <ThemeToggle />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 pb-16">
        {checking ? (
          <p className="text-sm text-blue-900/60 dark:text-blue-200/70">Loading…</p>
        ) : user ? (
          <HomePage user={user} onSessionExpired={sessionExpired} />
        ) : (
          <AuthPage onLoggedIn={loadUser} notice={notice} />
        )}
      </main>
    </div>
  )
}
