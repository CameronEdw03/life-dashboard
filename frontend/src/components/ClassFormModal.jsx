import { useState } from 'react'
import { createClass, updateClass, uploadSyllabus } from '../api'
import { btnPrimary, btnSecondary, errorBox, input, label } from '../lib/ui'
import Modal, { ModalBody, ModalFooter } from './Modal'
import SyllabusPicker, { checkSyllabusFile } from './SyllabusPicker'

// Add a class (with an optional syllabus), or edit one when `existing` is passed
export default function ClassFormModal({ existing, onClose, onSaved }) {
  const [subject, setSubject] = useState(existing?.subject ?? '')
  const [professor, setProfessor] = useState(existing?.professor ?? '')
  const [file, setFile] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    if (!subject.trim() || !professor.trim()) return setError('Enter both the class name and the professor.')
    if (file) {
      const problem = checkSyllabusFile(file)
      if (problem) return setError(problem)
    }
    setBusy(true)
    setError('')

    const data = { subject: subject.trim(), professor: professor.trim() }
    let saved
    try {
      saved = existing ? await updateClass(existing.id, data) : await createClass(data)
    } catch (err) {
      setError(err.message)
      setBusy(false)
      return
    }

    // The class exists now; if only the upload fails, say so instead of losing the class
    let uploadError = null
    if (file) {
      try {
        await uploadSyllabus(saved.id, file)
      } catch (err) {
        uploadError = `The class was saved, but the syllabus didn't upload: ${err.message}`
      }
    }
    onSaved(saved, uploadError)
  }

  return (
    <Modal
      title={existing ? 'Edit class' : 'New class'}
      description={existing ? undefined : 'Add a course you’re taking this term.'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} noValidate>
        <ModalBody>
          {error && <p className={errorBox}>{error}</p>}
          <div>
            <label htmlFor="c-subject" className={label}>Class name</label>
            <input id="c-subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Intro to Java" className={input} />
          </div>
          <div>
            <label htmlFor="c-prof" className={label}>Professor</label>
            <input id="c-prof" value={professor} onChange={(e) => setProfessor(e.target.value)} placeholder="e.g. Dr. Smith" className={input} />
          </div>
          {!existing && (
            <div>
              <span className={label}>
                Syllabus <span className="font-normal text-fg-subtle">· optional</span>
              </span>
              <SyllabusPicker file={file} onChange={setFile} disabled={busy} />
            </div>
          )}
        </ModalBody>
        <ModalFooter>
          <button type="button" onClick={onClose} className={btnSecondary}>Cancel</button>
          <button type="submit" disabled={busy} className={btnPrimary}>
            {busy ? 'Saving…' : existing ? 'Save changes' : 'Create class'}
          </button>
        </ModalFooter>
      </form>
    </Modal>
  )
}
