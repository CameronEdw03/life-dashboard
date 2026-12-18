import { useState } from 'react'
import { addReminder, createAssignment } from '../api'
import { REMINDER_PRESETS, formatDuration, fromLocalInput, toLocalInput } from '../lib/dates'
import { parseAssignments } from '../lib/parseAssignments'
import { CATEGORIES, btnPrimary, btnSecondary, categoryLabel, errorBox, inputSm, label, select, selectSm, textarea } from '../lib/ui'
import Modal, { ModalBody, ModalFooter } from './Modal'

const EXAMPLE = `Problem set 4 — Jan 20
Quiz 2: Fri, Jan 22 at 10am
Read chapter 5
Midterm exam 2/12 at 9am`

// Add several assignments at once: paste one per line, check the parsed preview, then add them all.
// Pass classId to lock the class, or classes to let the user pick one.
export default function PasteAssignmentsModal({ classes, classId, onClose, onCreated }) {
  const [step, setStep] = useState('paste') // paste -> review
  const [text, setText] = useState('')
  const [target, setTarget] = useState(classId ?? classes?.[0]?.id ?? '')
  const [rows, setRows] = useState([])
  const [reminders, setReminders] = useState(() => new Set())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function review() {
    const parsed = parseAssignments(text)
    if (parsed.length === 0) return setError('Paste at least one assignment, one per line.')
    setRows(parsed.map((p, i) => ({ id: i, include: true, title: p.title, category: p.category, due: toLocalInput(p.due), line: p.line })))
    setError('')
    setStep('review')
  }

  const update = (id, field, value) => setRows((list) => list.map((r) => (r.id === id ? { ...r, [field]: value } : r)))
  const toggleReminder = (minutes) =>
    setReminders((prev) => {
      const next = new Set(prev)
      if (next.has(minutes)) next.delete(minutes)
      else next.add(minutes)
      return next
    })

  const included = rows.filter((r) => r.include)
  const missingTitle = included.some((r) => !r.title.trim())
  const noDate = included.filter((r) => !r.due).length

  async function addAll() {
    if (!target) return setError('Choose a class.')
    if (missingTitle) return setError('Every included row needs a title.')
    setBusy(true)
    setError('')
    let added = 0
    const failed = []
    // One at a time, so they're created in the order they were pasted
    for (const row of included) {
      try {
        const due = fromLocalInput(row.due)
        const created = await createAssignment(target, { title: row.title.trim(), category: row.category, due_date: due })
        added++
        if (due) {
          const dueMs = new Date(due).getTime()
          const usable = [...reminders].filter((m) => dueMs - m * 60_000 > Date.now())
          await Promise.allSettled(usable.map((m) => addReminder(created.id, m)))
        }
      } catch {
        failed.push(row.id)
      }
    }
    if (failed.length === 0) return onCreated(added)
    // Keep only the rows that failed, so trying again doesn't create duplicates
    setRows((list) => list.filter((r) => failed.includes(r.id)))
    setError(`Added ${added}. ${failed.length} couldn’t be added - check them and try again.`)
    setBusy(false)
  }

  return (
    <Modal
      title="Paste a list of assignments"
      description={step === 'paste' ? 'One per line. Dates like “Jan 20”, “1/20” or “Fri, Jan 22 at 10am” are picked up automatically.' : 'Check what was found, fix anything that’s off, then add them.'}
      onClose={onClose}
      size="xl"
    >
      <ModalBody>
        {error && <p className={errorBox}>{error}</p>}

        {classId === undefined && (
          <div className="max-w-xs">
            <label htmlFor="p-class" className={label}>Class</label>
            <select id="p-class" value={target} onChange={(e) => setTarget(Number(e.target.value))} className={select}>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.subject}</option>
              ))}
            </select>
          </div>
        )}

        {step === 'paste' ? (
          <div>
            <label htmlFor="p-text" className={label}>Assignments</label>
            <textarea id="p-text" rows={9} value={text} onChange={(e) => setText(e.target.value)} placeholder={EXAMPLE} className={`${textarea} font-mono text-[13px]`} />
          </div>
        ) : (
          <>
            <div className="max-h-[45vh] overflow-auto rounded-md border border-line">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-subtle text-left text-xs font-medium text-fg-muted">
                  <tr>
                    <th className="w-10 px-3 py-2"><span className="sr-only">Include</span></th>
                    <th className="px-2 py-2">Title</th>
                    <th className="w-32 px-2 py-2">Type</th>
                    <th className="w-52 px-2 py-2">Due</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((r) => (
                    <tr key={r.id} className={r.include ? '' : 'opacity-50'}>
                      <td className="px-3 py-1.5">
                        <input
                          type="checkbox"
                          checked={r.include}
                          onChange={(e) => update(r.id, 'include', e.target.checked)}
                          aria-label={`Include ${r.title || r.line}`}
                          className="h-4 w-4 accent-[var(--color-accent)]"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input value={r.title} onChange={(e) => update(r.id, 'title', e.target.value)} aria-label="Title" title={r.line} className={inputSm} />
                      </td>
                      <td className="px-2 py-1.5">
                        <select value={r.category} onChange={(e) => update(r.id, 'category', e.target.value)} aria-label="Type" className={selectSm}>
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>{categoryLabel(c)}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="datetime-local"
                          value={r.due}
                          onChange={(e) => update(r.id, 'due', e.target.value)}
                          aria-label="Due"
                          className={`${inputSm} ${r.due ? '' : 'border-dashed'}`}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {noDate > 0 && (
              <p className="text-xs text-fg-muted">
                No date found for {noDate} {noDate === 1 ? 'assignment' : 'assignments'} (dashed). Add one, or leave it blank.
              </p>
            )}

            <div>
              <span id="p-reminders" className={label}>
                Reminders for all <span className="font-normal text-fg-subtle">· optional</span>
              </span>
              <div role="group" aria-labelledby="p-reminders" className="flex flex-wrap gap-1.5">
                {REMINDER_PRESETS.map((minutes) => {
                  const on = reminders.has(minutes)
                  return (
                    <button
                      key={minutes}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleReminder(minutes)}
                      className={`h-7 rounded-md border px-2.5 text-xs font-medium transition-colors ${
                        on ? 'border-accent bg-accent text-white' : 'border-line text-fg-muted hover:border-line-strong hover:bg-subtle hover:text-fg'
                      }`}
                    >
                      {formatDuration(minutes)}
                    </button>
                  )
                })}
              </div>
              <p className="mt-1.5 text-xs text-fg-muted">Added to every assignment with a due date, skipping any time that has already passed.</p>
            </div>
          </>
        )}
      </ModalBody>
      <ModalFooter>
        {step === 'paste' ? (
          <>
            <button type="button" onClick={onClose} className={btnSecondary}>Cancel</button>
            <button type="button" onClick={review} disabled={!text.trim()} className={btnPrimary}>Review</button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => setStep('paste')} disabled={busy} className={`${btnSecondary} mr-auto`}>Back</button>
            <button type="button" onClick={onClose} disabled={busy} className={btnSecondary}>Cancel</button>
            <button type="button" onClick={addAll} disabled={busy || included.length === 0} className={btnPrimary}>
              {busy ? 'Adding…' : `Add ${included.length} ${included.length === 1 ? 'assignment' : 'assignments'}`}
            </button>
          </>
        )}
      </ModalFooter>
    </Modal>
  )
}
