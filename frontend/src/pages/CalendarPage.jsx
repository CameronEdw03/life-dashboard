import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { listAssignments, upcomingAssignments, updateAssignment } from '../api'
import { useClasses } from '../ClassesContext'
import AssignmentFormModal from '../components/AssignmentFormModal'
import AssignmentPanel from '../components/AssignmentPanel'
import { EmptyState, PageHeader } from '../components/common'
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon, PlusIcon } from '../components/icons'
import { useToast } from '../components/ToastProvider'
import { addDays, dayKey, formatTime, isSameDay, monthGrid, parseDate, startOfDay } from '../lib/dates'
import { btnPrimary, btnSecondaryCompact, classColor, errorBox, iconBtn } from '../lib/ui'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MAX_PER_DAY = 3
const monthName = new Intl.DateTimeFormat(undefined, { month: 'long' })
const dayHeading = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
const shortDay = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric' })

// "Overdue", "Today", "Tomorrow", then "Monday, Dec 21"
function upcomingGroup(due, today) {
  if (due < today) return 'Overdue'
  const days = Math.round((startOfDay(due) - startOfDay(today)) / 86400000)
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  return dayHeading.format(due)
}

export default function CalendarPage() {
  const { classes } = useClasses()
  const { toast, isHidden } = useToast()
  const [today] = useState(() => new Date())
  const [month, setMonth] = useState(() => ({ year: today.getFullYear(), month: today.getMonth() }))
  const [assignments, setAssignments] = useState([])
  const [upcoming, setUpcoming] = useState(null)
  const [hidden, setHidden] = useState(() => new Set()) // class ids toggled off
  const [dragId, setDragId] = useState(null) // assignment being dragged
  const [dropKey, setDropKey] = useState(null) // day it would land on
  const [error, setError] = useState('')
  const [newFor, setNewFor] = useState(null) // a Date while the "new assignment" dialog is open
  const [openId, setOpenId] = useState(null)
  const [expandedDay, setExpandedDay] = useState(null)

  const days = useMemo(() => monthGrid(month.year, month.month), [month])

  // Only fetch what's visible: the 6-week grid, in the user's local time
  const load = useCallback(async () => {
    try {
      const [inRange, soon] = await Promise.all([
        listAssignments({ start: days[0].toISOString(), end: addDays(days[days.length - 1], 1).toISOString() }),
        upcomingAssignments(14),
      ])
      setAssignments(inRange)
      setUpcoming(soon)
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [days])

  useEffect(() => {
    load()
  }, [load])

  const byDay = useMemo(() => {
    const map = new Map()
    for (const a of assignments) {
      if (hidden.has(a.class_id) || isHidden(`assignment:${a.id}`)) continue
      const key = dayKey(parseDate(a.due_date))
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(a)
    }
    return map
  }, [assignments, hidden, isHidden])

  const upcomingGroups = useMemo(() => {
    const groups = []
    for (const a of (upcoming ?? []).filter((x) => !isHidden(`assignment:${x.id}`))) {
      const name = upcomingGroup(parseDate(a.due_date), today)
      if (groups.at(-1)?.name !== name) groups.push({ name, items: [] })
      groups.at(-1).items.push(a)
    }
    return groups
  }, [upcoming, today, isHidden])

  const classById = useMemo(() => new Map((classes ?? []).map((c) => [c.id, c])), [classes])

  const shiftMonth = (delta) =>
    setMonth(({ year, month: m }) => {
      const d = new Date(year, m + delta, 1)
      return { year: d.getFullYear(), month: d.getMonth() }
    })

  const toggleClass = (id) =>
    setHidden((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  // Drag-to-reschedule: keep the time of day, change the date. The server moves its reminders too.
  async function reschedule(a, next, previous, offerUndo) {
    setAssignments((list) => list.map((x) => (x.id === a.id ? { ...x, due_date: next.toISOString() } : x)))
    try {
      await updateAssignment(a.id, { due_date: next.toISOString() })
      if (offerUndo) {
        toast({
          message: `Moved “${a.title}” to ${shortDay.format(next)}`,
          action: { label: 'Undo', onClick: () => reschedule(a, previous, next, false) },
        })
      }
    } catch (err) {
      toast({ message: `Couldn’t move it: ${err.message}`, tone: 'error' })
    }
    load()
  }

  function dropOn(day, assignmentId) {
    const a = assignments.find((x) => x.id === assignmentId)
    const previous = parseDate(a?.due_date)
    if (!a || !previous || isSameDay(previous, day)) return
    const next = new Date(day)
    next.setHours(previous.getHours(), previous.getMinutes(), 0, 0)
    reschedule(a, next, previous, true)
  }

  const endDrag = () => {
    setDragId(null)
    setDropKey(null)
  }

  // New assignments from a day default to 11:59 PM that day
  const openNew = (date) => {
    const due = new Date(date)
    due.setHours(23, 59, 0, 0)
    setNewFor(due)
  }

  const hasClasses = classes?.length > 0
  const isCurrentMonth = month.year === today.getFullYear() && month.month === today.getMonth()

  return (
    <>
      <PageHeader
        title={
          <>
            <span>{monthName.format(new Date(month.year, month.month, 1))}</span>
            <span className="font-normal text-fg-subtle">{month.year}</span>
          </>
        }
        actions={
          <>
            <div className="flex items-center">
              <button type="button" onClick={() => shiftMonth(-1)} aria-label="Previous month" className={iconBtn}>
                <ChevronLeftIcon />
              </button>
              <button
                type="button"
                onClick={() => setMonth({ year: today.getFullYear(), month: today.getMonth() })}
                disabled={isCurrentMonth}
                className={btnSecondaryCompact}
              >
                Today
              </button>
              <button type="button" onClick={() => shiftMonth(1)} aria-label="Next month" className={iconBtn}>
                <ChevronRightIcon />
              </button>
            </div>
            {hasClasses && (
              <button type="button" onClick={() => openNew(today)} className={btnPrimary}>
                <PlusIcon /> New assignment
              </button>
            )}
          </>
        }
      >
        {hasClasses && classes.length > 1 && (
          <div className="mt-4 flex flex-wrap gap-1.5" aria-label="Show or hide classes">
            {classes.map((c) => {
              const off = hidden.has(c.id)
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggleClass(c.id)}
                  aria-pressed={!off}
                  className={`flex h-7 items-center gap-1.5 rounded-md border px-2 text-xs font-medium transition-colors ${
                    off ? 'border-dashed border-line text-fg-subtle' : 'border-line text-fg hover:bg-subtle'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${off ? 'bg-line-strong' : classColor(c.id).dot}`} />
                  {c.subject}
                </button>
              )
            })}
          </div>
        )}
      </PageHeader>

      <div className="grid grid-cols-1 gap-6 px-6 py-6 lg:px-8 xl:grid-cols-[minmax(0,1fr)_17rem]">
        <div>
          {error && <p className={`${errorBox} mb-4`}>{error}</p>}

          {classes?.length === 0 && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-subtle/50 px-4 py-3">
              <p className="text-sm text-fg">Add a class to start putting assignments on your calendar.</p>
              <Link to="/classes" className={btnSecondaryCompact}>Go to classes</Link>
            </div>
          )}

          <div className="overflow-hidden rounded-lg border border-line bg-surface">
            <div className="grid grid-cols-7 border-b border-line">
              {WEEKDAYS.map((d) => (
                <div key={d} className="px-2.5 py-2 text-xs font-medium text-fg-muted">{d}</div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {days.map((day, i) => {
                const key = dayKey(day)
                const items = byDay.get(key) ?? []
                const inMonth = day.getMonth() === month.month
                const isToday = isSameDay(day, today)
                const expanded = expandedDay === key
                const visible = expanded ? items : items.slice(0, MAX_PER_DAY)
                return (
                  <div
                    key={key}
                    onClick={() => hasClasses && openNew(day)}
                    onDragOver={(e) => {
                      if (dragId == null) return
                      e.preventDefault()
                      e.dataTransfer.dropEffect = 'move'
                      if (dropKey !== key) setDropKey(key)
                    }}
                    onDrop={(e) => {
                      e.preventDefault()
                      const id = Number(e.dataTransfer.getData('text/plain'))
                      endDrag()
                      if (id) dropOn(day, id)
                    }}
                    className={`group min-h-[7.25rem] border-line p-1.5 transition-colors ${i % 7 !== 6 ? 'border-r' : ''} ${i < 35 ? 'border-b' : ''} ${
                      dropKey === key ? 'bg-accent-soft shadow-[inset_0_0_0_2px_var(--color-accent)]' : inMonth ? '' : 'bg-subtle/40'
                    } ${hasClasses ? 'cursor-pointer' : ''}`}
                  >
                    <div className="mb-1 flex items-center justify-between px-1">
                      <span
                        className={`flex h-6 min-w-6 items-center justify-center rounded-full text-xs tabular-nums ${
                          isToday ? 'bg-accent px-1.5 font-semibold text-white' : inMonth ? 'font-medium text-fg' : 'text-fg-subtle'
                        }`}
                      >
                        {day.getDate()}
                      </span>
                      {hasClasses && <PlusIcon className="h-3.5 w-3.5 text-fg-subtle opacity-0 transition-opacity group-hover:opacity-100" />}
                    </div>
                    <ul className="flex flex-wrap gap-1 px-1 sm:block sm:space-y-px sm:px-0">
                      {visible.map((a) => (
                        <li key={a.id}>
                          <button
                            type="button"
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData('text/plain', String(a.id))
                              e.dataTransfer.effectAllowed = 'move'
                              setDragId(a.id)
                            }}
                            onDragEnd={endDrag}
                            onClick={(e) => {
                              e.stopPropagation()
                              setOpenId(a.id)
                            }}
                            title={`${a.title} · ${classById.get(a.class_id)?.subject ?? ''} · ${formatTime(parseDate(a.due_date))} — drag to another day to reschedule`}
                            className={`flex cursor-grab items-center gap-1.5 rounded p-0.5 text-left text-xs transition-colors hover:bg-subtle active:cursor-grabbing sm:w-full sm:px-1 ${
                              dragId === a.id ? 'opacity-40' : ''
                            }`}
                          >
                            <span className={`h-2 w-2 shrink-0 rounded-full sm:h-1.5 sm:w-1.5 ${classColor(a.class_id).dot} ${a.completed ? 'opacity-40' : ''}`} />
                            <span className={`hidden truncate sm:block ${a.completed ? 'text-fg-subtle line-through' : 'text-fg'}`}>{a.title}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                    {items.length > MAX_PER_DAY && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setExpandedDay(expanded ? null : key)
                        }}
                        className="mt-0.5 rounded px-1 text-[11px] font-medium text-fg-muted hover:text-fg"
                      >
                        {expanded ? 'Show less' : `${items.length - MAX_PER_DAY} more`}
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
          {hasClasses && <p className="mt-2 hidden text-xs text-fg-subtle sm:block">Drag an assignment to another day to reschedule it. Click a day to add one.</p>}
        </div>

        <aside>
          <h2 className="mb-3 text-sm font-semibold text-fg">Upcoming</h2>
          {upcoming === null ? null : upcomingGroups.length === 0 ? (
            <div className="rounded-lg border border-line">
              <EmptyState icon={<CalendarIcon />} title="Nothing due soon" description="Unfinished work due in the next two weeks shows up here." />
            </div>
          ) : (
            <div className="space-y-5">
              {upcomingGroups.map((group) => (
                <section key={group.name}>
                  <h3 className={`mb-1 text-xs font-medium ${group.name === 'Overdue' ? 'text-danger' : 'text-fg-muted'}`}>{group.name}</h3>
                  <ul className="-mx-2">
                    {group.items.map((a) => (
                      <li key={a.id}>
                        <button
                          type="button"
                          onClick={() => setOpenId(a.id)}
                          className="flex w-full items-start gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-subtle"
                        >
                          <span className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${classColor(a.class_id).dot}`} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm text-fg">{a.title}</span>
                            <span className="block truncate text-xs text-fg-muted">
                              {classById.get(a.class_id)?.subject} · {formatTime(parseDate(a.due_date))}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </aside>
      </div>

      {newFor && (
        <AssignmentFormModal
          classes={classes}
          defaultDue={newFor}
          onClose={() => setNewFor(null)}
          onCreated={() => {
            setNewFor(null)
            load()
          }}
        />
      )}
      {openId && <AssignmentPanel assignmentId={openId} classes={classes ?? []} onClose={() => setOpenId(null)} onChanged={load} />}
    </>
  )
}
