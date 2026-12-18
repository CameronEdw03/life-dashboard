import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { CloseIcon } from './icons'

// Short messages at the bottom of the screen, optionally with an action ("Undo").
//
//   const { toast, scheduleDelete, isHidden } = useToast()
//   toast({ message: 'Saved' })
//   scheduleDelete({ key: `note:${id}`, message: 'Note deleted', run: () => deleteNote(id), onDone: reload })
//
// scheduleDelete hides the item right away (lists filter with isHidden) and only calls the API
// after the Undo window. Undo just un-hides it - nothing was deleted, so nothing has to be rebuilt.
const ToastContext = createContext(null)
const UNDO_MS = 5000
let nextId = 0

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const [hidden, setHidden] = useState(() => new Set())
  const pending = useRef(new Map()) // key -> { timer, run, onDone }

  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), [])

  const toast = useCallback(
    ({ message, action, tone = 'default', duration = 4000 }) => {
      const id = ++nextId
      setToasts((list) => [...list.slice(-2), { id, message, action, tone }])
      setTimeout(() => dismiss(id), duration)
      return id
    },
    [dismiss],
  )

  const unhide = (key) =>
    setHidden((set) => {
      const next = new Set(set)
      next.delete(key)
      return next
    })

  const commit = useCallback(
    async (key) => {
      const job = pending.current.get(key)
      if (!job) return
      clearTimeout(job.timer)
      pending.current.delete(key)
      try {
        await job.run()
        job.onDone?.()
      } catch (err) {
        unhide(key)
        toast({ message: `Couldn’t delete: ${err.message}`, tone: 'error', duration: 6000 })
      }
    },
    [toast],
  )

  const scheduleDelete = useCallback(
    ({ key, message, run, onDone }) => {
      setHidden((set) => new Set(set).add(key))
      const timer = setTimeout(() => commit(key), UNDO_MS)
      pending.current.set(key, { timer, run, onDone })
      toast({
        message,
        duration: UNDO_MS,
        action: {
          label: 'Undo',
          onClick: () => {
            clearTimeout(timer)
            pending.current.delete(key)
            unhide(key)
          },
        },
      })
    },
    [commit, toast],
  )

  // Send every waiting delete now (before signing out, or when the tab is closing)
  const flushDeletes = useCallback(() => {
    for (const key of [...pending.current.keys()]) commit(key)
  }, [commit])

  useEffect(() => {
    window.addEventListener('pagehide', flushDeletes)
    return () => window.removeEventListener('pagehide', flushDeletes)
  }, [flushDeletes])

  const isHidden = useCallback((key) => hidden.has(key), [hidden])
  const value = useMemo(() => ({ toast, scheduleDelete, flushDeletes, isHidden }), [toast, scheduleDelete, flushDeletes, isHidden])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-[70] flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex max-w-md animate-pop-in items-center gap-3 rounded-lg py-2 pl-4 pr-2 text-sm shadow-lg ${
              t.tone === 'error' ? 'bg-red-600 text-white' : 'bg-fg text-canvas'
            }`}
          >
            <span className="min-w-0 truncate">{t.message}</span>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  t.action.onClick()
                  dismiss(t.id)
                }}
                className="shrink-0 rounded px-2 py-1 text-sm font-semibold text-blue-300 hover:bg-white/10 dark:text-blue-600 dark:hover:bg-black/5"
              >
                {t.action.label}
              </button>
            )}
            <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss" className="shrink-0 rounded p-1 opacity-60 hover:bg-white/10 hover:opacity-100 dark:hover:bg-black/5">
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext)
