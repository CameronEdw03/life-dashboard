import { useEffect, useState } from 'react'
import { getClasses } from '../api'

// Placeholder signed-in page: proves the token works end to end by loading the user's classes
export default function HomePage({ user, onSessionExpired }) {
  const [classes, setClasses] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    getClasses()
      .then(setClasses)
      .catch((err) => {
        if (err.status === 401) onSessionExpired()
        else setError(err.message)
      })
  }, [onSessionExpired])

  return (
    <div className="w-full max-w-2xl">
      <h1 className="text-2xl font-semibold tracking-tight text-blue-950 dark:text-white">Your classes</h1>
      <p className="mt-1 text-sm text-blue-900/60 dark:text-blue-200/70">Signed in as {user.email}</p>

      <div className="mt-6 rounded-2xl border border-blue-100 bg-white shadow-xl shadow-blue-900/5 dark:border-blue-800/60 dark:bg-blue-900/40 dark:shadow-black/20">
        {error && <p className="p-6 text-sm text-red-600 dark:text-red-300">{error}</p>}
        {!error && classes === null && <p className="p-6 text-sm text-blue-900/60 dark:text-blue-200/70">Loading…</p>}
        {!error && classes?.length === 0 && (
          <p className="p-6 text-sm text-blue-900/60 dark:text-blue-200/70">No classes yet.</p>
        )}
        {classes?.length > 0 && (
          <ul className="divide-y divide-blue-100 dark:divide-blue-800/60">
            {classes.map((c) => (
              <li key={c.id} className="flex items-center justify-between px-6 py-4">
                <span className="font-medium text-blue-950 dark:text-white">{c.subject}</span>
                <span className="text-sm text-blue-900/60 dark:text-blue-200/70">{c.professor}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
