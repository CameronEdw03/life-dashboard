import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import {
  deleteAssignment,
  getAssignment,
  listNotes,
  listReminders,
  setAssignmentCompleted,
  updateAssignment,
} from '../api'
import { formatDateTime, formatRelative, fromLocalInput, parseDate, toLocalInput } from '../lib/dates'
import { CATEGORIES, btnPrimary, btnSecondary, categoryLabel, classColor, errorBox, iconBtn } from '../lib/ui'
import { useConfirm } from './ConfirmProvider'
import { CheckIcon, CloseIcon, TrashIcon } from './icons'
import Modal from './Modal'
import NotesSection from './NotesSection'
import RemindersSection from './RemindersSection'

const toForm = (a) => ({
  title: a.title,
  category: a.category,
  due: toLocalInput(parseDate(a.due_date)),
  description: a.description ?? '',
})

const propertyInput =
  'h-8 w-full rounded-md border border-transparent bg-transparent px-2 text-sm text-fg transition-colors hover:border-line focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20'

// Side panel for one assignment: edit details, mark done, reminders and notes.
// onChanged lets the page behind it refresh (calendar, class list).
export default function AssignmentPanel({ assignmentId, classes, onClose, onChanged }) {
  const confirm = useConfirm()
  const [assignment, setAssignment] = useState(null)
  const [form, setForm] = useState(null)
  const [reminders, setReminders] = useState([])
  const [notes, setNotes] = useState([])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const loadReminders = useCallback(() => listReminders(assignmentId).then(setReminders), [assignmentId])
  const loadNotes = useCallback(() => listNotes(assignmentId).then(setNotes), [assignmentId])

  useEffect(() => {
    Promise.all([getAssignment(assignmentId), listReminders(assignmentId), listNotes(assignmentId)])
      .then(([a, r, n]) => {
        setAssignment(a)
        setForm(toForm(a))
        setReminders(r)
        setNotes(n)
      })
      .catch((err) => setError(err.message))
  }, [assignmentId])

  const course = classes.find((c) => c.id === assignment?.class_id)
  const dirty = assignment && form && JSON.stringify(form) !== JSON.stringify(toForm(assignment))
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }))

  async function save(e) {
    e?.preventDefault()
    if (!form.title.trim()) return setError('Title can’t be empty.')
    setSaving(true)
    setError('')
    try {
      const updated = await updateAssignment(assignmentId, {
        title: form.title.trim(),
        category: form.category,
        due_date: fromLocalInput(form.due),
        description: form.description.trim() || null,
      })
      setAssignment(updated)
      setForm(toForm(updated))
      await loadReminders() // the server moves (or removes) reminders when the due date changes
      onChanged?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function toggleComplete() {
    try {
      const updated = await setAssignmentCompleted(assignmentId, !assignment.completed)
      setAssignment(updated)
      onChanged?.()
    } catch (err) {
      setError(err.message)
    }
  }

  async function remove() {
    const ok = await confirm({
      title: 'Delete assignment?',
      message: `“${assignment.title}” and its reminders and notes will be permanently deleted.`,
      confirmLabel: 'Delete',
      danger: true,
    })
    if (!ok) return
    try {
      await deleteAssignment(assignmentId)
      onChanged?.()
      onClose()
    } catch (err) {
      setError(err.message)
    }
  }

  const due = parseDate(assignment?.due_date)
  const overdue = due && !assignment.completed && due < new Date()

  return (
    <Modal title={assignment?.title ?? 'Assignment'} onClose={onClose} variant="panel">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line px-4">
        {course ? (
          <Link to={`/classes/${course.id}`} onClick={onClose} className="flex min-w-0 items-center gap-2 rounded px-1 text-sm text-fg-muted hover:text-fg">
            <span className={`h-2 w-2 shrink-0 rounded-full ${classColor(course.id).dot}`} />
            <span className="truncate">{course.subject}</span>
          </Link>
        ) : (
          <span />
        )}
        <div className="flex items-center gap-1">
          {assignment && (
            <>
              <button
                type="button"
                onClick={toggleComplete}
                aria-pressed={assignment.completed}
                className={`mr-1 inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[13px] font-medium transition-colors ${
                  assignment.completed
                    ? 'border-transparent bg-accent-soft text-accent-fg'
                    : 'border-line-strong text-fg hover:bg-subtle'
                }`}
              >
                <CheckIcon className="h-3.5 w-3.5" />
                {assignment.completed ? 'Completed' : 'Mark complete'}
              </button>
              <button type="button" onClick={remove} aria-label="Delete assignment" title="Delete assignment" className={`${iconBtn} hover:text-danger`}>
                <TrashIcon />
              </button>
            </>
          )}
          <button type="button" onClick={onClose} aria-label="Close" className={iconBtn}>
            <CloseIcon />
          </button>
        </div>
      </header>

      {!assignment ? (
        <div className="p-6">{error ? <p className={errorBox}>{error}</p> : <p className="text-sm text-fg-muted">Loading…</p>}</div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto">
            <form onSubmit={save} className="px-6 pb-6 pt-5">
              <input
                value={form.title}
                onChange={set('title')}
                aria-label="Title"
                className={`-mx-2 w-[calc(100%+1rem)] rounded-md border border-transparent bg-transparent px-2 py-1 text-xl font-semibold tracking-tight text-fg hover:border-line focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 ${
                  assignment.completed ? 'text-fg-muted line-through' : ''
                }`}
              />
              <p className={`mt-1 text-[13px] ${overdue ? 'font-medium text-danger' : 'text-fg-muted'}`}>
                {assignment.completed
                  ? `Completed ${formatRelative(parseDate(assignment.completed_at))}`
                  : due
                    ? overdue
                      ? `Overdue · was due ${formatRelative(due)}`
                      : `Due ${formatRelative(due)} · ${formatDateTime(due)}`
                    : 'No due date'}
              </p>

              {error && <p className={`${errorBox} mt-4`}>{error}</p>}

              <dl className="mt-5 grid grid-cols-[6rem_1fr] items-center gap-x-2 gap-y-1 text-sm">
                <dt className="text-fg-muted">Due</dt>
                <dd>
                  <input type="datetime-local" value={form.due} onChange={set('due')} aria-label="Due date" className={propertyInput} />
                </dd>
                <dt className="text-fg-muted">Type</dt>
                <dd>
                  <select value={form.category} onChange={set('category')} aria-label="Type" className={`${propertyInput} select-chevron pr-7`}>
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{categoryLabel(c)}</option>
                    ))}
                  </select>
                </dd>
              </dl>

              <textarea
                value={form.description}
                onChange={set('description')}
                rows={3}
                placeholder="Add a description…"
                aria-label="Description"
                className="-mx-2 mt-4 block w-[calc(100%+1rem)] resize-none rounded-md border border-transparent bg-transparent px-2 py-1.5 text-sm leading-relaxed text-fg placeholder:text-fg-subtle hover:border-line focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
            </form>

            <div className="space-y-8 border-t border-line px-6 py-6">
              <RemindersSection assignment={assignment} reminders={reminders} onChange={loadReminders} />
              <NotesSection assignmentId={assignmentId} notes={notes} onChange={loadNotes} />
            </div>
          </div>

          {dirty && (
            <div className="flex shrink-0 items-center justify-between gap-3 border-t border-line bg-surface px-4 py-3">
              <span className="text-[13px] text-fg-muted">Unsaved changes</span>
              <div className="flex gap-2">
                <button type="button" onClick={() => setForm(toForm(assignment))} className={btnSecondary}>Discard</button>
                <button type="button" onClick={save} disabled={saving} className={btnPrimary}>{saving ? 'Saving…' : 'Save'}</button>
              </div>
            </div>
          )}
        </>
      )}
    </Modal>
  )
}
