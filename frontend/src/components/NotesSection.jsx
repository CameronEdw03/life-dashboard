import { useState } from 'react'
import { addNote, deleteNote, updateNote } from '../api'
import { formatDateTime, formatRelative, parseDate } from '../lib/dates'
import { btnGhostSm, btnPrimarySm, errorBox, sectionTitle, textarea } from '../lib/ui'
import { NoteIcon } from './icons'
import { useToast } from './ToastProvider'

export default function NotesSection({ assignmentId, notes, onChange }) {
  const { scheduleDelete, isHidden } = useToast()
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState(null) // { id, body }
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(action) {
    setBusy(true)
    setError('')
    try {
      await action()
      await onChange()
      return true
    } catch (err) {
      setError(err.message)
      return false
    } finally {
      setBusy(false)
    }
  }

  async function handleAdd(e) {
    e?.preventDefault()
    if (!draft.trim()) return
    if (await run(() => addNote(assignmentId, draft))) setDraft('')
  }

  async function handleSave() {
    if (!editing.body.trim()) return
    if (await run(() => updateNote(editing.id, editing.body))) setEditing(null)
  }

  function handleDelete(id) {
    scheduleDelete({ key: `note:${id}`, message: 'Note deleted', run: () => deleteNote(id), onDone: onChange })
  }

  const shown = notes.filter((n) => !isHidden(`note:${n.id}`))

  // Cmd/Ctrl + Enter saves
  const submitOnShortcut = (save) => (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      save()
    }
  }

  return (
    <section>
      <h3 className={`${sectionTitle} mb-3 flex items-center gap-2`}>
        <NoteIcon className="h-4 w-4 text-fg-muted" /> Notes
        {shown.length > 0 && <span className="font-normal text-fg-subtle">{shown.length}</span>}
      </h3>
      {error && <p className={`${errorBox} mb-3`}>{error}</p>}

      <form onSubmit={handleAdd} className="rounded-md border border-line-strong bg-surface focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20">
        <textarea
          rows={2}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={submitOnShortcut(handleAdd)}
          placeholder="Write a note…"
          aria-label="New note"
          maxLength={5000}
          className="block w-full resize-none rounded-t-md bg-transparent px-3 py-2 text-sm text-fg placeholder:text-fg-subtle focus:outline-none"
        />
        <div className="flex items-center justify-between px-2 pb-2">
          <span className="pl-1 text-[11px] text-fg-subtle">⌘ Enter to save</span>
          <button type="submit" disabled={busy || !draft.trim()} className={btnPrimarySm}>Add note</button>
        </div>
      </form>

      {shown.length > 0 && (
        <ul className="mt-4 space-y-4">
          {shown.map((note) => (
            <li key={note.id} className="group">
              {editing?.id === note.id ? (
                <div>
                  <textarea
                    rows={3}
                    value={editing.body}
                    onChange={(e) => setEditing({ ...editing, body: e.target.value })}
                    onKeyDown={submitOnShortcut(handleSave)}
                    aria-label="Edit note"
                    maxLength={5000}
                    className={textarea}
                    autoFocus
                  />
                  <div className="mt-2 flex justify-end gap-1">
                    <button type="button" onClick={() => setEditing(null)} className={btnGhostSm}>Cancel</button>
                    <button type="button" onClick={handleSave} disabled={busy || !editing.body.trim()} className={btnPrimarySm}>Save</button>
                  </div>
                </div>
              ) : (
                <div className="border-l-2 border-line pl-3">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-xs text-fg-muted" title={formatDateTime(parseDate(note.created_at))}>
                      {formatRelative(parseDate(note.created_at))}
                      {note.updated_at && ' · edited'}
                    </span>
                    <span className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      <button type="button" onClick={() => setEditing({ id: note.id, body: note.body })} className="rounded px-1.5 text-xs text-fg-muted hover:bg-subtle hover:text-fg">
                        Edit
                      </button>
                      <button type="button" onClick={() => handleDelete(note.id)} className="rounded px-1.5 text-xs text-fg-muted hover:bg-danger-soft hover:text-danger">
                        Delete
                      </button>
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-fg">{note.body}</p>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
