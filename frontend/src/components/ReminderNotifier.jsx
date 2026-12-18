import { useCallback, useEffect, useRef, useState } from 'react'
import { listSentReminders } from '../api'
import { useClasses } from '../ClassesContext'
import { formatDateTime, formatDuration, formatRelative, parseDate } from '../lib/dates'
import { playDing } from '../lib/sound'
import { btnPrimarySm, btnGhostSm, classColor, iconBtnSm } from '../lib/ui'
import AssignmentPanel from './AssignmentPanel'
import { BellIcon, CloseIcon } from './icons'

const POLL_MS = 20_000
const MAX_VISIBLE = 4
const MAX_REMEMBERED = 300

// Which reminders this browser has already shown, per user, so a refresh doesn't pop them up again
const seenKey = (userId) => `seenReminders:${userId}`
function loadSeen(userId) {
  try {
    return new Set(JSON.parse(localStorage.getItem(seenKey(userId)) ?? '[]'))
  } catch {
    return new Set()
  }
}
function saveSeen(userId, seen) {
  localStorage.setItem(seenKey(userId), JSON.stringify([...seen].slice(-MAX_REMEMBERED)))
}

// The reminder sender (the Kubernetes CronJob) marks reminders as sent. While the app is open,
// this checks for newly sent ones and pops each up once, with a ding. Reminders sent while the
// app was closed (in the last 24 hours) show up the next time it's opened.
export default function ReminderNotifier({ userId }) {
  const { classes } = useClasses()
  const [toasts, setToasts] = useState([])
  const [openId, setOpenId] = useState(null)
  const seen = useRef(loadSeen(userId))

  const poll = useCallback(async () => {
    let sent
    try {
      sent = await listSentReminders()
    } catch {
      return // offline or API restarting: try again next time (a 401 signs out on its own)
    }
    const fresh = sent.filter((r) => !seen.current.has(r.id))
    if (fresh.length === 0) return
    fresh.forEach((r) => seen.current.add(r.id))
    saveSeen(userId, seen.current)
    setToasts((current) => [...fresh, ...current])
    playDing()
  }, [userId])

  useEffect(() => {
    poll()
    const timer = setInterval(poll, POLL_MS)
    // Background tabs get their timers slowed down, so also check the moment the tab comes back
    const onVisible = () => document.visibilityState === 'visible' && poll()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [poll])

  // Show a count in the tab title so a reminder is noticeable from another tab
  useEffect(() => {
    const base = 'Study Companion'
    document.title = toasts.length ? `(${toasts.length}) Reminder · ${base}` : base
  }, [toasts.length])

  const dismiss = (id) => setToasts((current) => current.filter((t) => t.id !== id))

  const open = (toast) => {
    dismiss(toast.id)
    setOpenId(toast.assignment_id)
  }

  const visible = toasts.slice(0, MAX_VISIBLE)
  const hiddenCount = toasts.length - visible.length

  return (
    <>
      <div
        aria-live="polite"
        aria-label="Reminders"
        className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[22rem] max-w-[calc(100vw-2rem)] flex-col gap-2"
      >
        {visible.map((t) => {
          const due = parseDate(t.due_date)
          const overdue = due && due < new Date()
          return (
            <div key={t.id} role="status" className="pointer-events-auto animate-pop-in rounded-lg border border-line bg-surface p-3.5 shadow-lg shadow-black/10 dark:shadow-black/40">
              <div className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent-fg">
                  <BellIcon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-xs text-fg-muted">
                    <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${classColor(t.class_id).dot}`} />
                    <span className="truncate">{t.class_subject}</span>
                  </p>
                  <p className="mt-0.5 truncate text-sm font-semibold text-fg">{t.assignment_title}</p>
                  <p className={`mt-0.5 text-[13px] ${overdue ? 'text-danger' : 'text-fg-muted'}`} title={formatDateTime(due)}>
                    {due ? (overdue ? `Was due ${formatRelative(due)}` : `Due ${formatRelative(due)}`) : `${formatDuration(t.minutes_before)} reminder`}
                  </p>
                </div>
                <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss reminder" className={`${iconBtnSm} -mr-1 -mt-1`}>
                  <CloseIcon className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="mt-3 flex justify-end gap-1.5">
                <button type="button" onClick={() => dismiss(t.id)} className={btnGhostSm}>Dismiss</button>
                <button type="button" onClick={() => open(t)} className={btnPrimarySm}>Open assignment</button>
              </div>
            </div>
          )
        })}
        {toasts.length > 1 && (
          <div className="pointer-events-auto flex items-center justify-between rounded-md border border-line bg-surface px-3 py-1.5 text-xs text-fg-muted shadow-sm">
            <span>{hiddenCount > 0 ? `${hiddenCount} more reminder${hiddenCount === 1 ? '' : 's'}` : `${toasts.length} reminders`}</span>
            <button type="button" onClick={() => setToasts([])} className="font-medium text-fg hover:underline">Dismiss all</button>
          </div>
        )}
      </div>

      {openId && <AssignmentPanel assignmentId={openId} classes={classes ?? []} onClose={() => setOpenId(null)} />}
    </>
  )
}
