import { useCallback, useEffect, useRef, useState } from 'react'
import { createProjectNote, deleteProjectNote, listProjectNotes, updateProjectNote } from '../api'
import { formatShortDate, formatTime, isSameDay, parseDate } from '../lib/dates'
import { btnPrimarySm, errorBox, iconBtn } from '../lib/ui'
import { EmptyState } from './common'
import { NoteIcon, PlusIcon, TrashIcon } from './icons'
import { useToast } from './ToastProvider'

const SAVE_DELAY_MS = 700

const noteLabel = (n) => n.title.trim() || n.body.trim().split('\n')[0].slice(0, 80) || 'Untitled'

function editedLabel(value) {
  const date = parseDate(value)
  if (!date) return ''
  return isSameDay(date, new Date()) ? formatTime(date) : formatShortDate(date)
}

// A project's notes: list on the left, editor on the right. Typing saves automatically
// (shortly after you pause), and any pending save is sent before switching notes or leaving.
export default function ProjectNotes({ projectId }) {
  const { scheduleDelete, isHidden } = useToast()
  const [notes, setNotes] = useState(null)
  const [activeId, setActiveId] = useState(null)
  const [status, setStatus] = useState('saved') // saved | pending | saving | error
  const [error, setError] = useState('')
  const pending = useRef(null) // { id, changes, timer }
  const focusTitle = useRef(false) // set by "New note": put the cursor in the title once it renders

  const load = useCallback(
    () =>
      listProjectNotes(projectId)
        .then((list) => {
          setNotes(list)
          setActiveId((id) => id ?? list[0]?.id ?? null)
        })
        .catch((err) => setError(err.message)),
    [projectId],
  )

  useEffect(() => {
    load()
  }, [load])

  // Send whatever is waiting, now. Safe to call when nothing is pending.
  const flush = useCallback(async () => {
    const job = pending.current
    if (!job) return
    clearTimeout(job.timer)
    pending.current = null
    setStatus('saving')
    try {
      const saved = await updateProjectNote(job.id, job.changes)
      // Only take the server's timestamp: the text on screen may already be newer than this save
      setNotes((list) => list?.map((n) => (n.id === saved.id ? { ...n, updated_at: saved.updated_at } : n)))
      setStatus(pending.current ? 'pending' : 'saved')
    } catch (err) {
      setStatus('error')
      setError(`Couldn’t save your note: ${err.message}`)
    }
  }, [])

  // Leaving the page or the Notes tab, or closing the tab, saves what was typed
  useEffect(() => {
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [flush])

  const shown = (notes ?? []).filter((n) => !isHidden(`project-note:${n.id}`))
  // Fall back to the first note, so something is always open (e.g. after deleting or undoing)
  const active = shown.find((n) => n.id === activeId) ?? shown[0] ?? null

  // Runs after the editor has rendered, so the title field exists (it doesn't yet when the
  // first note replaces the empty state)
  useEffect(() => {
    if (focusTitle.current && active) {
      focusTitle.current = false
      document.getElementById('note-title')?.focus()
    }
  }, [active])

  function edit(id, field, value) {
    setNotes((list) => list.map((n) => (n.id === id ? { ...n, [field]: value } : n)))
    const changes = pending.current?.id === id ? pending.current.changes : {}
    if (pending.current && pending.current.id !== id) flush()
    clearTimeout(pending.current?.timer)
    pending.current = { id, changes: { ...changes, [field]: value }, timer: setTimeout(flush, SAVE_DELAY_MS) }
    setStatus('pending')
  }

  async function select(id) {
    await flush()
    setActiveId(id)
  }

  async function addNote() {
    await flush()
    try {
      const note = await createProjectNote(projectId)
      setNotes((list) => [note, ...(list ?? [])])
      setActiveId(note.id)
      setStatus('saved')
      focusTitle.current = true
    } catch (err) {
      setError(err.message)
    }
  }

  async function remove(note) {
    await flush()
    setActiveId(shown.find((n) => n.id !== note.id)?.id ?? null)
    scheduleDelete({
      key: `project-note:${note.id}`,
      message: `Deleted “${noteLabel(note)}”`,
      run: () => deleteProjectNote(note.id),
      onDone: () => setNotes((list) => list?.filter((n) => n.id !== note.id)),
    })
  }

  if (notes === null) return error ? <p className={errorBox}>{error}</p> : <div className="h-64" />

  if (shown.length === 0) {
    return (
      <div className="rounded-lg border border-line bg-surface">
        <EmptyState
          icon={<NoteIcon className="h-5 w-5" />}
          title="No notes yet"
          description="Keep meeting notes, research and ideas for this project in one place."
          action={
            <button type="button" onClick={addNote} className={btnPrimarySm}>
              <PlusIcon className="h-3.5 w-3.5" /> New note
            </button>
          }
        />
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {error && (
        <div className={`${errorBox} flex items-start justify-between gap-3`}>
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="shrink-0 text-xs font-medium hover:underline">Dismiss</button>
        </div>
      )}
      <div className="grid min-h-[28rem] grid-cols-1 overflow-hidden rounded-lg border border-line bg-surface md:grid-cols-[16rem_minmax(0,1fr)]">
        <aside className="flex flex-col border-b border-line md:border-b-0 md:border-r">
          <div className="flex items-center justify-between px-3 py-2.5">
            <span className="text-xs font-medium text-fg-muted">{shown.length} {shown.length === 1 ? 'note' : 'notes'}</span>
            <button type="button" onClick={addNote} className={btnPrimarySm}>
              <PlusIcon className="h-3.5 w-3.5" /> New
            </button>
          </div>
          <ul className="max-h-56 overflow-y-auto md:max-h-none md:flex-1">
            {shown.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => select(n.id)}
                  aria-current={n.id === active?.id}
                  className={`block w-full border-l-2 px-3 py-2.5 text-left transition-colors ${
                    n.id === active?.id ? 'border-accent bg-subtle' : 'border-transparent hover:bg-subtle/60'
                  }`}
                >
                  <span className={`block truncate text-sm ${n.title.trim() || n.body.trim() ? 'text-fg' : 'italic text-fg-subtle'}`}>{noteLabel(n)}</span>
                  <span className="block text-xs tabular-nums text-fg-subtle">{editedLabel(n.updated_at)}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        {active ? (
          <article className="flex min-w-0 flex-col">
            <div className="flex items-center gap-2 border-b border-line px-5 py-2">
              <span className="flex-1 text-xs text-fg-subtle" aria-live="polite">
                {status === 'error' ? <span className="text-danger">Not saved</span> : status === 'saved' ? `Saved · edited ${editedLabel(active.updated_at)}` : 'Saving…'}
              </span>
              <button type="button" onClick={() => remove(active)} aria-label="Delete note" title="Delete note" className={`${iconBtn} hover:text-danger`}>
                <TrashIcon />
              </button>
            </div>
            <input
              id="note-title"
              value={active.title}
              onChange={(e) => edit(active.id, 'title', e.target.value)}
              onBlur={flush}
              maxLength={200}
              placeholder="Untitled"
              aria-label="Note title"
              className="w-full bg-transparent px-5 pt-4 text-lg font-semibold text-fg placeholder:text-fg-subtle focus:outline-none"
            />
            <textarea
              value={active.body}
              onChange={(e) => edit(active.id, 'body', e.target.value)}
              onBlur={flush}
              maxLength={50000}
              placeholder="Start writing…"
              aria-label="Note"
              className="min-h-80 w-full flex-1 resize-none bg-transparent px-5 pb-5 pt-2 text-sm leading-relaxed text-fg placeholder:text-fg-subtle focus:outline-none"
            />
          </article>
        ) : (
          <div className="flex items-center justify-center p-8 text-sm text-fg-muted">Select a note</div>
        )}
      </div>
    </div>
  )
}
