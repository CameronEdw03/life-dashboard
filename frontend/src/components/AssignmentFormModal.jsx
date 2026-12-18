import { useState } from 'react'
import { addReminder, createAssignment } from '../api'
import { REMINDER_PRESETS, formatDuration, fromLocalInput, toLocalInput } from '../lib/dates'
import { CATEGORIES, btnPrimary, btnSecondary, categoryLabel, errorBox, input, label, select, textarea } from '../lib/ui'
import Modal, { ModalBody, ModalFooter } from './Modal'

// Create an assignment, optionally with reminders.
// Pass classId to lock the class, or classes to let the user pick one.
export default function AssignmentFormModal({ classes, classId, defaultDue, onClose, onCreated }) {
  const [form, setForm] = useState({
    classId: classId ?? classes?.[0]?.id ?? '',
    title: '',
    category: 'homework',
    due: defaultDue ? toLocalInput(defaultDue) : '',
    description: '',
  })
  const [reminders, setReminders] = useState(() => new Set()) // minutes before due
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [created, setCreated] = useState(null) // set if the assignment saved but a reminder didn't

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }))

  const due = form.due ? new Date(form.due) : null
  // A reminder is only possible if its time is still in the future
  const available = (minutes) => due && due.getTime() - minutes * 60_000 > Date.now()
  const chosen = [...reminders].filter(available).sort((a, b) => b - a)

  const toggleReminder = (minutes) =>
    setReminders((prev) => {
      const next = new Set(prev)
      if (next.has(minutes)) next.delete(minutes)
      else next.add(minutes)
      return next
    })

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.title.trim()) return setError('Give the assignment a title.')
    if (!form.classId) return setError('Choose a class.')
    setBusy(true)
    setError('')

    let assignment
    try {
      assignment = await createAssignment(form.classId, {
        title: form.title.trim(),
        category: form.category,
        due_date: fromLocalInput(form.due),
        description: form.description.trim() || null,
      })
    } catch (err) {
      setError(err.message)
      setBusy(false)
      return
    }

    // The assignment exists now. Add the reminders; if any fail, say which, but keep the assignment.
    const results = await Promise.allSettled(chosen.map((minutes) => addReminder(assignment.id, minutes)))
    const failed = chosen.filter((_, i) => results[i].status === 'rejected')
    if (failed.length === 0) return onCreated(assignment)

    setCreated(assignment)
    setError(
      `The assignment was created, but ${failed.length === 1 ? 'this reminder' : 'these reminders'} couldn't be added: ` +
        `${failed.map(formatDuration).join(', ')} before. You can add ${failed.length === 1 ? 'it' : 'them'} from the assignment.`,
    )
    setBusy(false)
  }

  return (
    <Modal title="New assignment" onClose={created ? () => onCreated(created) : onClose}>
      <form onSubmit={handleSubmit} noValidate>
        <ModalBody>
          {error && <p className={errorBox}>{error}</p>}

          <fieldset disabled={Boolean(created)} className="space-y-4 disabled:opacity-60">
            <div>
              <label htmlFor="a-title" className={label}>Title</label>
              <input id="a-title" value={form.title} onChange={set('title')} placeholder="e.g. Problem set 3" className={input} />
            </div>

            {classId === undefined && (
              <div>
                <label htmlFor="a-class" className={label}>Class</label>
                <select id="a-class" value={form.classId} onChange={set('classId')} className={select}>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.subject}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="a-category" className={label}>Type</label>
                <select id="a-category" value={form.category} onChange={set('category')} className={select}>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{categoryLabel(c)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="a-due" className={label}>Due</label>
                <input id="a-due" type="datetime-local" value={form.due} onChange={set('due')} className={input} />
              </div>
            </div>

            <div>
              <span id="a-reminders" className={label}>
                Reminders <span className="font-normal text-fg-subtle">· optional</span>
              </span>
              <div role="group" aria-labelledby="a-reminders" className="flex flex-wrap gap-1.5">
                {REMINDER_PRESETS.map((minutes) => {
                  const on = reminders.has(minutes) && available(minutes)
                  return (
                    <button
                      key={minutes}
                      type="button"
                      aria-pressed={on}
                      disabled={!available(minutes)}
                      onClick={() => toggleReminder(minutes)}
                      title={!due ? 'Set a due date first' : !available(minutes) ? 'That time has already passed' : undefined}
                      className={`h-7 rounded-md border px-2.5 text-xs font-medium transition-colors disabled:pointer-events-none disabled:opacity-40 ${
                        on
                          ? 'border-accent bg-accent text-white'
                          : 'border-line text-fg-muted hover:border-line-strong hover:bg-subtle hover:text-fg'
                      }`}
                    >
                      {formatDuration(minutes)}
                    </button>
                  )
                })}
              </div>
              <p className="mt-1.5 text-xs text-fg-muted">
                {!due
                  ? 'Set a due date to choose reminders.'
                  : chosen.length
                    ? `You’ll be reminded ${chosen.map(formatDuration).join(', ')} before it’s due.`
                    : 'Pick when you’d like to be reminded before it’s due.'}
              </p>
            </div>

            <div>
              <label htmlFor="a-desc" className={label}>
                Description <span className="font-normal text-fg-subtle">· optional</span>
              </label>
              <textarea id="a-desc" rows={3} value={form.description} onChange={set('description')} className={textarea} />
            </div>
          </fieldset>
        </ModalBody>
        <ModalFooter>
          {created ? (
            <button type="button" onClick={() => onCreated(created)} className={btnPrimary}>Done</button>
          ) : (
            <>
              <button type="button" onClick={onClose} className={btnSecondary}>Cancel</button>
              <button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'Creating…' : 'Create assignment'}</button>
            </>
          )}
        </ModalFooter>
      </form>
    </Modal>
  )
}
