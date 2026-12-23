import { useState } from 'react'
import { createProject, moveProject, updateProject } from '../api'
import { useClasses } from '../ClassesContext'
import { fromLocalInput, parseDate, toLocalInput } from '../lib/dates'
import { TASK_COLUMNS, btnPrimary, btnSecondary, errorBox, input, label, select, textarea } from '../lib/ui'
import Modal, { ModalBody, ModalFooter } from './Modal'

// Create a project, or edit one when `existing` is passed. Without a classId, the user picks the class.
export default function ProjectFormModal({ classId, status = 'todo', existing, onClose, onSaved }) {
  const { classes } = useClasses()
  const pickClass = !existing && !classId
  const [form, setForm] = useState({
    classId: classId ?? classes?.[0]?.id ?? '',
    status: existing?.status ?? status,
    name: existing?.name ?? '',
    description: existing?.description ?? '',
    due: toLocalInput(parseDate(existing?.due_date)),
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }))

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.name.trim()) return setError('Give the project a name.')
    if (pickClass && !form.classId) return setError('Pick a class for the project.')
    setBusy(true)
    setError('')
    const data = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      due_date: fromLocalInput(form.due),
    }
    try {
      if (!existing) return onSaved(await createProject(Number(form.classId), { ...data, status }))
      let saved = await updateProject(existing.id, data)
      if (form.status !== existing.status) {
        const board = await moveProject(existing.id, form.status, Number.MAX_SAFE_INTEGER)
        saved = board.find((p) => p.id === existing.id) ?? saved
      }
      onSaved(saved)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <Modal
      title={existing ? 'Edit project' : 'New project'}
      description={existing ? undefined : 'A project gets its own task board and notes.'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} noValidate>
        <ModalBody>
          {error && <p className={errorBox}>{error}</p>}
          {pickClass && (
            <div>
              <label htmlFor="p-class" className={label}>Class</label>
              <select id="p-class" value={form.classId} onChange={set('classId')} className={select}>
                {classes?.map((c) => (
                  <option key={c.id} value={c.id}>{c.subject}</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="p-name" className={label}>Name</label>
            <input id="p-name" value={form.name} onChange={set('name')} maxLength={200} placeholder="e.g. Final project: text adventure" className={input} />
          </div>
          <div>
            <label htmlFor="p-desc" className={label}>
              Description <span className="font-normal text-fg-subtle">· optional</span>
            </label>
            <textarea id="p-desc" rows={3} value={form.description} onChange={set('description')} maxLength={5000} placeholder="Goal, requirements, team members…" className={textarea} />
          </div>
          {existing && (
            <div>
              <label htmlFor="p-status" className={label}>Status</label>
              <select id="p-status" value={form.status} onChange={set('status')} className={select}>
                {TASK_COLUMNS.map((c) => (
                  <option key={c.status} value={c.status}>{c.label}</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="p-due" className={label}>
              Due <span className="font-normal text-fg-subtle">· optional</span>
            </label>
            <input id="p-due" type="datetime-local" value={form.due} onChange={set('due')} className={input} />
          </div>
        </ModalBody>
        <ModalFooter>
          <button type="button" onClick={onClose} className={btnSecondary}>Cancel</button>
          <button type="submit" disabled={busy} className={btnPrimary}>
            {busy ? 'Saving…' : existing ? 'Save changes' : 'Create project'}
          </button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
