import { useState } from 'react'
import { createAssignment } from '../api'
import { fromLocalInput, toLocalInput } from '../lib/dates'
import { CATEGORIES, btnPrimary, btnSecondary, categoryLabel, errorBox, input, label, select, textarea } from '../lib/ui'
import Modal, { ModalBody, ModalFooter } from './Modal'

// Create an assignment. Pass classId to lock the class, or classes to let the user pick one.
export default function AssignmentFormModal({ classes, classId, defaultDue, onClose, onCreated }) {
  const [form, setForm] = useState({
    classId: classId ?? classes?.[0]?.id ?? '',
    title: '',
    category: 'homework',
    due: defaultDue ? toLocalInput(defaultDue) : '',
    description: '',
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }))

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.title.trim()) return setError('Give the assignment a title.')
    if (!form.classId) return setError('Choose a class.')
    setBusy(true)
    setError('')
    try {
      const created = await createAssignment(form.classId, {
        title: form.title.trim(),
        category: form.category,
        due_date: fromLocalInput(form.due),
        description: form.description.trim() || null,
      })
      onCreated(created)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <Modal title="New assignment" onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate>
        <ModalBody>
          {error && <p className={errorBox}>{error}</p>}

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
            <label htmlFor="a-desc" className={label}>
              Description <span className="font-normal text-fg-subtle">· optional</span>
            </label>
            <textarea id="a-desc" rows={3} value={form.description} onChange={set('description')} className={textarea} />
          </div>
        </ModalBody>
        <ModalFooter>
          <button type="button" onClick={onClose} className={btnSecondary}>Cancel</button>
          <button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'Creating…' : 'Create assignment'}</button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
