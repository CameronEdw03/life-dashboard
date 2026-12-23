import { useEffect, useRef, useState } from 'react'
import { columnOf } from '../lib/board'
import { formatShortDate, isSameDay, parseDate } from '../lib/dates'
import { TASK_COLUMNS, inputSm } from '../lib/ui'
import { CheckIcon, PlusIcon } from './icons'

const COLUMN_DOT = { todo: 'bg-fg-subtle', in_progress: 'bg-accent', done: 'bg-emerald-500' }
const CARD = 'w-full rounded-md border border-line bg-surface px-3 py-2.5 text-left shadow-[0_1px_0_rgb(0_0_0/0.03)]'
const HOLD_MS = 200
const EDGE_PX = 64

// The slot under the pointer, counted without the dragged card (the same way the API counts)
function dropAt(board, x, y, dragId) {
  const column = document.elementFromPoint(x, y)?.closest('[data-column]')
  if (!column || !board.contains(column)) return null
  const cards = [...column.querySelectorAll('[data-card-id]')].filter((el) => Number(el.dataset.cardId) !== dragId)
  const i = cards.findIndex((el) => {
    const r = el.getBoundingClientRect()
    return y < r.top + r.height / 2
  })
  return { status: column.dataset.column, index: i === -1 ? cards.length : i }
}

// Pointer-based drag, so mouse, touch and pen all work. Mouse drags after a small move;
// touch drags after a short hold, so a normal swipe still scrolls the page.
export default function KanbanBoard({ items, onMove, onOpen, renderCard = (task) => <TaskCard task={task} />, renderFooter }) {
  const boardRef = useRef(null)
  const gesture = useRef(null)
  const suppressClick = useRef(false)
  const onMoveRef = useRef(onMove)
  const [drag, setDrag] = useState(null)

  useEffect(() => {
    onMoveRef.current = onMove
  }, [onMove])
  useEffect(() => () => gesture.current?.cleanup(), [])

  function startGesture(e, item) {
    if (e.button !== 0 || gesture.current) return
    const rect = e.currentTarget.getBoundingClientRect()
    const g = {
      touch: e.pointerType === 'touch',
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      active: false,
      drop: null,
    }
    gesture.current = g

    const update = () => {
      g.drop = dropAt(boardRef.current, g.x, g.y, item.id)
      setDrag({ item, x: g.x - (g.startX - rect.left), y: g.y - (g.startY - rect.top), width: rect.width, drop: g.drop })
    }
    const autoScroll = () => {
      const speed = g.y < EDGE_PX ? -14 : g.y > window.innerHeight - EDGE_PX ? 14 : 0
      if (speed) {
        window.scrollBy(0, speed)
        update()
      }
      g.frame = requestAnimationFrame(autoScroll)
    }
    const activate = () => {
      g.active = true
      update()
      g.frame = requestAnimationFrame(autoScroll)
    }
    const onPointerMove = (ev) => {
      if (ev.pointerId !== e.pointerId) return
      g.x = ev.clientX
      g.y = ev.clientY
      if (g.active) return update()
      const moved = Math.hypot(g.x - g.startX, g.y - g.startY)
      if (g.touch && moved > 8) cleanup()
      else if (!g.touch && moved > 4) activate()
    }
    const onPointerUp = (ev) => {
      if (ev.pointerId !== e.pointerId) return
      const { active, drop } = g
      cleanup()
      if (!active) return
      suppressClick.current = true
      setTimeout(() => (suppressClick.current = false))
      if (drop) onMoveRef.current(item, drop.status, drop.index)
    }
    const onTouchMove = (ev) => g.active && ev.preventDefault()
    const onKeyDown = (ev) => ev.key === 'Escape' && cleanup()
    const cleanup = () => {
      clearTimeout(g.timer)
      cancelAnimationFrame(g.frame)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', cleanup)
      window.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('keydown', onKeyDown)
      gesture.current = null
      setDrag(null)
    }
    g.cleanup = cleanup

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', cleanup)
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('keydown', onKeyDown)
    if (g.touch) g.timer = setTimeout(activate, HOLD_MS)
  }

  const drop = drag?.drop

  return (
    <div ref={boardRef} className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {TASK_COLUMNS.map(({ status, label }) => {
        const cards = columnOf(items, status)
        const isTarget = drop?.status === status
        let slot = 0

        return (
          <section
            key={status}
            aria-label={label}
            data-column={status}
            className={`flex min-h-48 flex-col rounded-lg border p-2 transition-colors ${
              isTarget ? 'border-accent/60 bg-accent-soft/60' : 'border-line bg-subtle/60'
            }`}
          >
            <header className="flex items-center gap-2 px-1.5 pb-2 pt-1">
              <span className={`h-2 w-2 rounded-full ${COLUMN_DOT[status]}`} />
              <h3 className="text-[13px] font-semibold text-fg">{label}</h3>
              <span className="text-xs tabular-nums text-fg-subtle">{cards.length}</span>
            </header>

            <ul className="flex flex-col gap-1.5">
              {cards.map((item) => {
                const dragging = item.id === drag?.item.id
                const line = isTarget && !dragging && drop.index === slot
                if (!dragging) slot += 1
                return (
                  <li key={item.id}>
                    {line && <DropLine />}
                    <button
                      type="button"
                      data-card-id={item.id}
                      onPointerDown={(e) => startGesture(e, item)}
                      onClick={() => !suppressClick.current && onOpen(item)}
                      onContextMenu={(e) => gesture.current?.touch && e.preventDefault()}
                      onDragStart={(e) => e.preventDefault()}
                      className={`${CARD} cursor-grab select-none transition [-webkit-touch-callout:none] hover:border-line-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
                        dragging ? 'opacity-40' : ''
                      }`}
                    >
                      {renderCard(item)}
                    </button>
                  </li>
                )
              })}
              {isTarget && drop.index >= slot && <DropLine />}
            </ul>

            {renderFooter?.(status, label)}
          </section>
        )
      })}

      {drag && (
        <div
          aria-hidden="true"
          className={`${CARD} pointer-events-none fixed left-0 top-0 z-50 cursor-grabbing shadow-lg ring-1 ring-accent/30`}
          style={{ width: drag.width, transform: `translate(${drag.x}px, ${drag.y}px) rotate(1.5deg)` }}
        >
          {renderCard(drag.item)}
        </div>
      )}
      {drag && <style>{'body { cursor: grabbing; user-select: none; }'}</style>}
    </div>
  )
}

const DropLine = () => <div className="mx-1 my-0.5 h-0.5 rounded-full bg-accent" aria-hidden="true" />

export function DueLabel({ date, done }) {
  const due = parseDate(date)
  if (!due) return null
  const now = new Date()
  const overdue = !done && due < now
  return (
    <span className={`mt-2 block text-xs tabular-nums ${overdue ? 'font-medium text-danger' : 'text-fg-muted'}`}>
      {overdue ? 'Overdue · ' : 'Due '}
      {isSameDay(due, now) ? 'today' : formatShortDate(due)}
    </span>
  )
}

function TaskCard({ task }) {
  const done = task.status === 'done'
  return (
    <>
      <span className={`flex items-start gap-1.5 text-sm ${done ? 'text-fg-muted' : 'text-fg'}`}>
        {done && <CheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />}
        <span className="min-w-0 break-words">{task.title}</span>
      </span>
      {task.details && <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-fg-muted">{task.details}</span>}
      <DueLabel date={task.due_date} done={done} />
    </>
  )
}

// "+ Add task" at the bottom of a column. Enter adds and keeps the box open for the next one.
export function AddTask({ status, label, onCreate }) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    if (!title.trim() || busy) return
    setBusy(true)
    const ok = await onCreate(status, title.trim())
    setBusy(false)
    if (ok) setTitle('')
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-1.5 flex h-8 items-center gap-1.5 rounded-md px-2 text-[13px] text-fg-muted transition-colors hover:bg-surface hover:text-fg"
      >
        <PlusIcon className="h-3.5 w-3.5" /> Add task
      </button>
    )
  }

  return (
    <form onSubmit={submit} className="mt-1.5">
      <input
        autoFocus // opened by an explicit click, so moving focus here is expected
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation()
            setOpen(false)
            setTitle('')
          }
        }}
        onBlur={() => !title.trim() && setOpen(false)}
        maxLength={200}
        readOnly={busy} // not disabled: that would drop focus and end quick entry
        placeholder="Task title, then Enter"
        aria-label={`New task in ${label}`}
        className={inputSm}
      />
    </form>
  )
}
