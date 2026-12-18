import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { listAssignments } from '../api'
import { useClasses } from '../ClassesContext'
import ClassFormModal from '../components/ClassFormModal'
import { EmptyState, PageHeader } from '../components/common'
import { BookIcon, PlusIcon } from '../components/icons'
import { useToast } from '../components/ToastProvider'
import { formatRelative, parseDate } from '../lib/dates'
import { btnPrimary, classColor, errorBox } from '../lib/ui'

export default function ClassesPage() {
  const { classes, error, reload } = useClasses()
  const { isHidden } = useToast()
  const [assignments, setAssignments] = useState([])
  const [adding, setAdding] = useState(false)
  const navigate = useNavigate()

  const loadAssignments = useCallback(() => listAssignments().then(setAssignments).catch(() => {}), [])
  useEffect(() => {
    loadAssignments()
  }, [loadAssignments])

  // Per-class summary: how much is still open and what's due next
  const summary = (classId) => {
    const now = new Date()
    const open = assignments.filter((a) => a.class_id === classId && !a.completed && !isHidden(`assignment:${a.id}`))
    const overdue = open.filter((a) => a.due_date && parseDate(a.due_date) < now).length
    const next = open.find((a) => a.due_date && parseDate(a.due_date) >= now)
    return { open: open.length, overdue, next }
  }

  async function handleSaved(saved, uploadError) {
    setAdding(false)
    await reload()
    navigate(`/classes/${saved.id}`, { state: { flash: uploadError } })
  }

  return (
    <>
      <PageHeader
        title="Classes"
        subtitle={classes?.length ? `${classes.length} ${classes.length === 1 ? 'class' : 'classes'} this term` : undefined}
        actions={
          classes?.length > 0 && (
            <button type="button" onClick={() => setAdding(true)} className={btnPrimary}>
              <PlusIcon /> New class
            </button>
          )
        }
      />

      <div className="px-6 py-6 lg:px-8">
        {error && <p className={errorBox}>{error}</p>}

        {classes?.length === 0 && (
          <div className="rounded-lg border border-dashed border-line-strong">
            <EmptyState
              icon={<BookIcon />}
              title="No classes yet"
              description="Add a class and its syllabus to start tracking assignments and due dates."
              action={
                <button type="button" onClick={() => setAdding(true)} className={btnPrimary}>
                  <PlusIcon /> New class
                </button>
              }
            />
          </div>
        )}

        {classes?.length > 0 && (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
            {classes.map((c) => {
              const { open, overdue, next } = summary(c.id)
              return (
                <li key={c.id}>
                  <Link
                    to={`/classes/${c.id}`}
                    className="flex h-full flex-col rounded-lg border border-line bg-surface p-4 transition-colors hover:border-line-strong hover:bg-subtle/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${classColor(c.id).dot}`} />
                      <h2 className="truncate text-[15px] font-semibold text-fg">{c.subject}</h2>
                    </div>
                    <p className="mt-0.5 truncate pl-5 text-sm text-fg-muted">{c.professor}</p>

                    <dl className="mt-5 flex gap-6 border-t border-line pt-3 text-sm">
                      <div>
                        <dt className="text-xs text-fg-muted">Open</dt>
                        <dd className="font-medium tabular-nums text-fg">{open}</dd>
                      </div>
                      {overdue > 0 && (
                        <div>
                          <dt className="text-xs text-fg-muted">Overdue</dt>
                          <dd className="font-medium tabular-nums text-danger">{overdue}</dd>
                        </div>
                      )}
                      <div className="min-w-0">
                        <dt className="text-xs text-fg-muted">Next due</dt>
                        <dd className="truncate text-fg">
                          {next ? (
                            <>
                              {next.title} <span className="text-fg-muted">· {formatRelative(parseDate(next.due_date))}</span>
                            </>
                          ) : (
                            <span className="text-fg-subtle">—</span>
                          )}
                        </dd>
                      </div>
                    </dl>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {adding && <ClassFormModal onClose={() => setAdding(false)} onSaved={handleSaved} />}
    </>
  )
}
