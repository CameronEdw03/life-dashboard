import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { dueTasks, listAssignments, setAssignmentCompleted } from '../api'
import { useClasses } from '../ClassesContext'
import AssignmentFormModal from '../components/AssignmentFormModal'
import AssignmentPanel from '../components/AssignmentPanel'
import { CompleteToggle, EmptyState, PageHeader } from '../components/common'
import { CheckIcon, FolderIcon, ListIcon, PlusIcon } from '../components/icons'
import PasteAssignmentsModal from '../components/PasteAssignmentsModal'
import { useToast } from '../components/ToastProvider'
import { addDays, formatDateTime, formatShortDate, formatTime, isSameDay, parseDate, startOfDay } from '../lib/dates'
import { badge, btnPrimary, btnSecondary, categoryLabel, classColor, errorBox } from '../lib/ui'

const LATER_PREVIEW = 5
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'long' })
const longDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
const shortDay = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

function greeting(now) {
  const h = now.getHours()
  if (h < 5) return 'Good evening'
  if (h < 12) return 'Good morning'
  if (h < 18) return 'Good afternoon'
  return 'Good evening'
}

// Open work split into the sections shown on the page
function groupOpen(assignments, now) {
  const today = startOfDay(now)
  const tomorrow = addDays(today, 1)
  const weekEnd = addDays(today, 8) // through 7 days after today
  const groups = { overdue: [], today: [], tomorrow: [], week: [], later: [], undated: [] }
  for (const a of assignments) {
    if (a.completed) continue
    const due = parseDate(a.due_date)
    if (!due) groups.undated.push(a)
    else if (due < now) groups.overdue.push(a)
    else if (isSameDay(due, today)) groups.today.push(a)
    else if (isSameDay(due, tomorrow)) groups.tomorrow.push(a)
    else if (due < weekEnd) groups.week.push(a)
    else groups.later.push(a)
  }
  return groups
}

export default function TodayPage() {
  const { classes } = useClasses()
  const { toast, isHidden } = useToast()
  const [now] = useState(() => new Date())
  const [assignments, setAssignments] = useState(null)
  const [projectTasks, setProjectTasks] = useState([])
  const [error, setError] = useState('')
  const [openId, setOpenId] = useState(null)
  const [adding, setAdding] = useState(false)
  const [pasting, setPasting] = useState(false)
  const [showAllLater, setShowAllLater] = useState(false)

  const load = useCallback(
    () =>
      listAssignments()
        .then((list) => {
          setAssignments(list)
          setError('')
        })
        .catch((err) => setError(err.message)),
    [],
  )
  useEffect(() => {
    load()
    // Project cards due this week; separate so a failure here doesn't hide the assignments
    dueTasks(7).then(setProjectTasks).catch(() => {})
  }, [load])

  const visible = useMemo(() => (assignments ?? []).filter((a) => !isHidden(`assignment:${a.id}`)), [assignments, isHidden])
  const groups = useMemo(() => groupOpen(visible, now), [visible, now])
  const classById = useMemo(() => new Map((classes ?? []).map((c) => [c.id, c])), [classes])

  const weekAgo = addDays(now, -7)
  const doneThisWeek = visible.filter((a) => a.completed && parseDate(a.completed_at) >= weekAgo).length
  const openCount = visible.filter((a) => !a.completed).length

  const progress = (classes ?? []).map((c) => {
    const mine = visible.filter((a) => a.class_id === c.id)
    return { course: c, done: mine.filter((a) => a.completed).length, total: mine.length }
  })

  async function setDone(a, done) {
    setAssignments((list) => list.map((x) => (x.id === a.id ? { ...x, completed: done, completed_at: done ? new Date().toISOString() : null } : x)))
    try {
      await setAssignmentCompleted(a.id, done)
      if (done) toast({ message: `Completed “${a.title}”`, action: { label: 'Undo', onClick: () => setDone(a, false) } })
    } catch (err) {
      toast({ message: err.message, tone: 'error' })
    }
    load()
  }

  const hasClasses = classes?.length > 0
  const nothingOpen = assignments !== null && openCount === 0

  const sections = [
    { key: 'overdue', title: 'Overdue', items: groups.overdue, tone: 'danger', when: (d) => shortDay.format(d) },
    { key: 'today', title: 'Today', items: groups.today, when: formatTime },
    { key: 'tomorrow', title: 'Tomorrow', items: groups.tomorrow, when: formatTime },
    { key: 'week', title: 'Next 7 days', items: groups.week, when: (d) => `${weekday.format(d)} · ${formatTime(d)}` },
    {
      key: 'later',
      title: 'Later',
      items: showAllLater ? groups.later : groups.later.slice(0, LATER_PREVIEW),
      more: groups.later.length - LATER_PREVIEW,
      when: formatShortDate,
    },
    { key: 'undated', title: 'No due date', items: groups.undated, when: () => '' },
  ]

  return (
    <>
      <PageHeader
        title={greeting(now)}
        subtitle={longDate.format(now)}
        actions={
          hasClasses && (
            <>
              <button type="button" onClick={() => setPasting(true)} className={btnSecondary}>
                <ListIcon /> Paste list
              </button>
              <button type="button" onClick={() => setAdding(true)} className={btnPrimary}>
                <PlusIcon /> New assignment
              </button>
            </>
          )
        }
      />

      <div className="px-6 py-6 lg:px-8">
        {error && <p className={`${errorBox} mb-6`}>{error}</p>}

        {classes?.length === 0 ? (
          <div className="rounded-lg border border-dashed border-line-strong">
            <EmptyState
              title="Welcome to Study Companion"
              description="Start by adding a class. Then add its assignments, and this page will show what’s due."
              action={<Link to="/classes" className={btnPrimary}>Add your first class</Link>}
            />
          </div>
        ) : (
          <>
            <dl className="mb-8 grid grid-cols-2 overflow-hidden rounded-lg border border-line bg-surface sm:grid-cols-4">
              {[
                ['Overdue', groups.overdue.length, groups.overdue.length > 0 ? 'text-danger' : 'text-fg'],
                ['Due today', groups.today.length, 'text-fg'],
                ['Next 7 days', groups.tomorrow.length + groups.week.length, 'text-fg'],
                ['Done this week', doneThisWeek, 'text-fg'],
              ].map(([name, value, color], i) => (
                <div key={name} className={`px-4 py-3 ${i > 0 ? 'border-l border-line' : ''} ${i === 2 ? 'max-sm:border-l-0 max-sm:border-t' : ''} ${i === 3 ? 'max-sm:border-t' : ''}`}>
                  <dt className="text-xs text-fg-muted">{name}</dt>
                  <dd className={`mt-0.5 text-2xl font-semibold tabular-nums tracking-tight ${color}`}>{assignments === null ? '–' : value}</dd>
                </div>
              ))}
            </dl>

            <div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1fr)_18rem]">
              <div className="space-y-7">
                {nothingOpen && (
                  <div className="rounded-lg border border-line">
                    <EmptyState
                      icon={<CheckIcon />}
                      title="You’re all caught up"
                      description="Nothing left to do. New assignments you add will show up here."
                    />
                  </div>
                )}

                {sections
                  .filter((s) => s.items.length > 0)
                  .map((s) => (
                    <section key={s.key}>
                      <h2 className={`mb-2 flex items-center gap-2 text-sm font-semibold ${s.tone === 'danger' ? 'text-danger' : 'text-fg'}`}>
                        {s.title}
                        <span className="text-xs font-normal tabular-nums text-fg-subtle">
                          {s.key === 'later' ? groups.later.length : s.items.length}
                        </span>
                      </h2>
                      <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
                        {s.items.map((a) => {
                          const due = parseDate(a.due_date)
                          const course = classById.get(a.class_id)
                          return (
                            <li key={a.id} className="flex items-center gap-3 pl-4 transition-colors hover:bg-subtle/50">
                              <CompleteToggle checked={a.completed} onChange={() => setDone(a, !a.completed)} label={`Mark ${a.title} done`} />
                              <button type="button" onClick={() => setOpenId(a.id)} className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pr-4 text-left">
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-sm text-fg">{a.title}</span>
                                  <span className="flex items-center gap-1.5 text-xs text-fg-muted">
                                    <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${classColor(a.class_id).dot}`} />
                                    <span className="truncate">{course?.subject}</span>
                                  </span>
                                </span>
                                <span className={`${badge} hidden sm:inline-flex`}>{categoryLabel(a.category)}</span>
                                {due && (
                                  <span
                                    className={`w-36 shrink-0 text-right text-[13px] tabular-nums ${s.tone === 'danger' ? 'text-danger' : 'text-fg-muted'}`}
                                    title={formatDateTime(due)}
                                  >
                                    {s.when(due)}
                                  </span>
                                )}
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                      {s.key === 'later' && s.more > 0 && (
                        <button type="button" onClick={() => setShowAllLater((v) => !v)} className="mt-2 text-[13px] font-medium text-fg-muted hover:text-fg">
                          {showAllLater ? 'Show less' : `Show ${s.more} more`}
                        </button>
                      )}
                    </section>
                  ))}
              </div>

              {(progress.length > 0 || projectTasks.length > 0) && (
                <aside className="space-y-6">
                  {projectTasks.length > 0 && (
                    <section>
                      <h2 className="mb-2 text-sm font-semibold text-fg">Project tasks</h2>
                      <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
                        {projectTasks.map((t) => {
                          const taskDue = parseDate(t.due_date)
                          const late = taskDue < now
                          return (
                            <li key={t.id}>
                              <Link to={`/classes/${t.class_id}/projects/${t.project_id}`} className="block px-3 py-2.5 transition-colors hover:bg-subtle/50">
                                <span className="block truncate text-sm text-fg">{t.title}</span>
                                <span className="mt-0.5 flex items-center gap-1.5 text-xs text-fg-muted">
                                  <FolderIcon className="h-3 w-3 shrink-0" />
                                  <span className="min-w-0 flex-1 truncate">{t.project_name}</span>
                                  <span className={`shrink-0 tabular-nums ${late ? 'font-medium text-danger' : ''}`} title={formatDateTime(taskDue)}>
                                    {late ? 'Overdue' : isSameDay(taskDue, now) ? formatTime(taskDue) : formatShortDate(taskDue)}
                                  </span>
                                </span>
                              </Link>
                            </li>
                          )
                        })}
                      </ul>
                    </section>
                  )}
                  {progress.length > 0 && (
                    <section>
                      <h2 className="mb-2 text-sm font-semibold text-fg">Progress</h2>
                      <ul className="space-y-1 rounded-lg border border-line bg-surface p-2">
                        {progress.map(({ course, done, total }) => (
                          <li key={course.id}>
                            <Link to={`/classes/${course.id}`} className="block rounded-md px-2 py-2 transition-colors hover:bg-subtle">
                              <div className="flex items-center justify-between gap-2 text-sm">
                                <span className="flex min-w-0 items-center gap-2">
                                  <span className={`h-2 w-2 shrink-0 rounded-full ${classColor(course.id).dot}`} />
                                  <span className="truncate text-fg">{course.subject}</span>
                                </span>
                                <span className="shrink-0 text-xs tabular-nums text-fg-muted">
                                  {total ? `${done}/${total}` : 'No work yet'}
                                </span>
                              </div>
                              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-subtle" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label={`${course.subject} progress`}>
                                <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
                              </div>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </aside>
              )}
            </div>
          </>
        )}
      </div>

      {adding && (
        <AssignmentFormModal
          classes={classes}
          onClose={() => setAdding(false)}
          onCreated={() => {
            setAdding(false)
            load()
          }}
        />
      )}
      {pasting && (
        <PasteAssignmentsModal
          classes={classes}
          onClose={() => setPasting(false)}
          onCreated={(count) => {
            setPasting(false)
            toast({ message: `Added ${count} ${count === 1 ? 'assignment' : 'assignments'}` })
            load()
          }}
        />
      )}
      {openId && <AssignmentPanel assignmentId={openId} classes={classes ?? []} onClose={() => setOpenId(null)} onChanged={load} />}
    </>
  )
}
