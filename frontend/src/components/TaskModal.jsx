import { useState } from 'react'
import { updateTask } from '../api'
import { formatDateTime, fromLocalInput, parseDate, toLocalInput } from '../lib/dates'
import { TASK_COLUMNS, btnDanger, btnPrimary, btnSecondary, errorBox, input, label, select, textarea } from '../lib/ui'
import { TrashIcon } from './icons'
import Modal, { ModalBody, ModalFooter } from './Modal'

// Edit a kanban card. Changing the column here is the keyboard-friendly alternative to dragging.
export default function TaskModal({ task, onClose, onSaved, onMove, onDelete }) {
  const [form, setForm] = useState({
    title: task.title,
    details: task.details ?? '',
    due: toLocalInput(parseDate(task.due_date)),
    status: task.status,
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }))

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.title.trim()) return setError('Give the task a title.')
    setBusy(true)
    setError('')
    try {
      await updateTask(task.id, {
        title: form.title.trim(),
        details: form.details.trim() || null,
        due_date: fromLocalInput(form.due),
      })
      // A new column puts the card at the bottom of it, same as dropping it there
      if (form.status !== task.status) await onMove(task, form.status, Number.MAX_SAFE_INTEGER)
      onSaved()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  const completed = parseDate(task.completed_at)

  return (
    <Modal title="Task" onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate>
        <ModalBody>
          {error && <p className={errorBox}>{error}</p>}
          <div>
            <label htmlFor="t-title" className={label}>Title</label>
            <input id="t-title" value={form.title} onChange={set('title')} maxLength={200} className={input} />
          </div>
          <div>
            <label htmlFor="t-details" className={label}>
              Details <span className="font-normal text-fg-subtle">· optional</span>
            </label>
            <textarea id="t-details" rows={4} value={form.details} onChange={set('details')} maxLength={5000} placeholder="Steps, links, who’s doing it…" className={textarea} />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="t-status" className={label}>Column</label>
              <select id="t-status" value={form.status} onChange={set('status')} className={select}>
                {TASK_COLUMNS.map((c) => (
                  <option key={c.status} value={c.status}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="t-due" className={label}>
                Due <span className="font-normal text-fg-subtle">· optional</span>
              </label>
              <input id="t-due" type="datetime-local" value={form.due} onChange={set('due')} className={input} />
            </div>
          </div>
          {completed && task.status === 'done' && <p className="text-xs text-fg-muted">Finished {formatDateTime(completed)}</p>}
        </ModalBody>
        <ModalFooter>
          <button type="button" onClick={() => onDelete(task)} className={`${btnDanger} mr-auto`}>
            <TrashIcon className="h-3.5 w-3.5" /> Delete
          </button>
          <button type="button" onClick={onClose} className={btnSecondary}>Cancel</button>
          <button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'Saving…' : 'Save'}</button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
