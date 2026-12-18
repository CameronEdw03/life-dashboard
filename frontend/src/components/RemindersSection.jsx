import { useState } from 'react'
import { addReminder, deleteReminder } from '../api'
import { formatDateTime, formatDuration, parseDate } from '../lib/dates'
import { btnSecondaryCompact, errorBox, iconBtnSm, inputSm, sectionTitle, selectSm } from '../lib/ui'
import { BellIcon, CloseIcon } from './icons'

const PRESETS = [15, 60, 180, 1440, 2880, 10080]
const UNITS = { minutes: 1, hours: 60, days: 1440 }

export default function RemindersSection({ assignment, reminders, onChange }) {
  const [amount, setAmount] = useState('')
  const [unit, setUnit] = useState('hours')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const due = parseDate(assignment.due_date)
  const existing = new Set(reminders.map((r) => r.minutes_before))
  const now = new Date()

  async function add(minutes) {
    setBusy(true)
    setError('')
    try {
      await addReminder(assignment.id, minutes)
      setAmount('')
      await onChange()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function remove(id) {
    setError('')
    try {
      await deleteReminder(id)
      await onChange()
    } catch (err) {
      setError(err.message)
    }
  }

  function addCustom(e) {
    e.preventDefault()
    const minutes = Math.round(Number(amount) * UNITS[unit])
    if (!minutes || minutes <= 0) return setError('Enter how long before the due date.')
    add(minutes)
  }

  return (
    <section>
      <h3 className={`${sectionTitle} mb-3 flex items-center gap-2`}>
        <BellIcon className="h-4 w-4 text-fg-muted" /> Reminders
      </h3>

      {!due ? (
        <p className="text-sm text-fg-muted">Set a due date to add reminders.</p>
      ) : (
        <>
          {error && <p className={`${errorBox} mb-3`}>{error}</p>}

          {reminders.length > 0 && (
            <ul className="mb-3 divide-y divide-line rounded-md border border-line">
              {reminders.map((r) => {
                const at = parseDate(r.remind_at)
                const status = r.sent_at ? 'Sent' : at <= now ? 'Sending' : 'Scheduled'
                return (
                  <li key={r.id} className="flex items-center gap-3 py-2 pl-3 pr-1.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-fg">{formatDuration(r.minutes_before)} before</p>
                      <p className="text-xs text-fg-muted tabular-nums">{formatDateTime(at)}</p>
                    </div>
                    <span className={`text-xs ${r.sent_at ? 'text-fg-subtle' : 'text-fg-muted'}`}>{status}</span>
                    <button type="button" onClick={() => remove(r.id)} aria-label={`Remove reminder ${formatDuration(r.minutes_before)} before`} className={iconBtnSm}>
                      <CloseIcon className="h-3.5 w-3.5" />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}

          <div className="mb-3 flex flex-wrap gap-1.5">
            {PRESETS.map((minutes) => {
              const passed = due - minutes * 60000 <= now
              const taken = existing.has(minutes)
              return (
                <button
                  key={minutes}
                  type="button"
                  disabled={busy || passed || taken}
                  onClick={() => add(minutes)}
                  title={passed ? 'That time has already passed' : taken ? 'Already set' : `Remind ${formatDuration(minutes)} before`}
                  className="h-7 rounded-md border border-line px-2.5 text-xs font-medium text-fg-muted transition-colors hover:border-line-strong hover:bg-subtle hover:text-fg disabled:pointer-events-none disabled:opacity-40"
                >
                  {formatDuration(minutes)}
                </button>
              )
            })}
          </div>

          <form onSubmit={addCustom} className="flex items-center gap-2">
            <input
              type="number"
              min="1"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Custom"
              aria-label="Custom reminder amount"
              className={`${inputSm} w-24`}
            />
            <select value={unit} onChange={(e) => setUnit(e.target.value)} aria-label="Unit" className={`${selectSm} w-28`}>
              {Object.keys(UNITS).map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>
            <span className="text-sm text-fg-muted">before</span>
            <button type="submit" disabled={busy || !amount} className={`${btnSecondaryCompact} ml-auto`}>Add</button>
          </form>
        </>
      )}
    </section>
  )
}
