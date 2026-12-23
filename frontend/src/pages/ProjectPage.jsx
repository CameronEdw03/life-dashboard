import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { createTask, deleteProject, deleteTask, getProject, listTasks, moveTask } from '../api'
import { useClasses } from '../ClassesContext'
import { EmptyState, PageHeader } from '../components/common'
import { BoardIcon, ChevronRightIcon, NoteIcon, PencilIcon, TrashIcon } from '../components/icons'
import KanbanBoard, { AddTask } from '../components/KanbanBoard'
import ProjectFormModal from '../components/ProjectFormModal'
import ProjectNotes from '../components/ProjectNotes'
import TaskModal from '../components/TaskModal'
import { useToast } from '../components/ToastProvider'
import { applyMove, indexInColumn } from '../lib/board'
import { formatDateTime, formatRelative, parseDate } from '../lib/dates'
import { btnDanger, btnSecondary, classColor, errorBox } from '../lib/ui'

const TABS = [
  { id: 'board', label: 'Board', icon: BoardIcon },
  { id: 'notes', label: 'Notes', icon: NoteIcon },
]

export default function ProjectPage() {
  const params = useParams()
  const classId = Number(params.classId)
  const projectId = Number(params.projectId)
  const { classes } = useClasses()
  const { scheduleDelete, isHidden, toast } = useToast()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const tab = searchParams.get('tab') === 'notes' ? 'notes' : 'board'
  const course = classes?.find((c) => c.id === classId)

  const [project, setProject] = useState(null)
  const [missing, setMissing] = useState(false)
  const [tasks, setTasks] = useState(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [openTask, setOpenTask] = useState(null)

  const loadTasks = useCallback(() => listTasks(projectId).then(setTasks).catch((err) => setError(err.message)), [projectId])

  useEffect(() => {
    getProject(projectId)
      .then((p) => (p.class_id === classId ? setProject(p) : setMissing(true)))
      .catch((err) => (err.status === 404 ? setMissing(true) : setError(err.message)))
    loadTasks()
  }, [projectId, classId, loadTasks])

  if (missing || (classes && !course) || isHidden(`project:${projectId}`)) {
    return (
      <EmptyState
        title="Project not found"
        description="It may have been deleted."
        action={<Link to={`/classes/${classId}`} className={btnSecondary}>Back to class</Link>}
      />
    )
  }
  if (!project || !course) return error ? <p className={`${errorBox} m-6`}>{error}</p> : null

  const visible = (tasks ?? []).filter((t) => !isHidden(`task:${t.id}`))
  const done = visible.filter((t) => t.status === 'done').length
  const due = parseDate(project.due_date)

  // Update the board immediately, then take the server's version (the source of truth).
  // If the save fails, put the card back where it was.
  async function move(task, status, index) {
    // Dropped back where it started: nothing to save
    const othersInColumn = visible.filter((t) => t.status === status && t.id !== task.id).length
    if (task.status === status && Math.min(index, othersInColumn) === indexInColumn(visible, task)) return
    const before = tasks
    setTasks((list) => applyMove(list, task.id, status, index))
    try {
      setTasks(await moveTask(task.id, status, index))
    } catch (err) {
      setTasks(before)
      toast({ message: `Couldn’t move “${task.title}”: ${err.message}`, tone: 'error', duration: 6000 })
    }
  }

  async function create(status, title) {
    try {
      const task = await createTask(projectId, { title, status })
      setTasks((list) => [...(list ?? []), task])
      return true
    } catch (err) {
      toast({ message: `Couldn’t add the task: ${err.message}`, tone: 'error', duration: 6000 })
      return false
    }
  }

  function removeTask(task) {
    setOpenTask(null)
    scheduleDelete({ key: `task:${task.id}`, message: `Deleted “${task.title}”`, run: () => deleteTask(task.id), onDone: loadTasks })
  }

  function removeProject() {
    navigate(`/classes/${classId}`)
    scheduleDelete({
      key: `project:${projectId}`,
      message: `Deleted ${project.name} and its tasks and notes`,
      run: () => deleteProject(projectId),
    })
  }

  return (
    <>
      <PageHeader
        eyebrow={
          <nav className="flex items-center gap-1 text-[13px] text-fg-muted" aria-label="Breadcrumb">
            <Link to="/classes" className="hover:text-fg">Classes</Link>
            <ChevronRightIcon className="h-3.5 w-3.5 text-fg-subtle" />
            <Link to={`/classes/${classId}`} className="flex items-center gap-1.5 truncate hover:text-fg">
              <span className={`h-2 w-2 shrink-0 rounded-full ${classColor(classId).dot}`} />
              {course.subject}
            </Link>
            <ChevronRightIcon className="h-3.5 w-3.5 text-fg-subtle" />
            <span className="truncate text-fg">{project.name}</span>
          </nav>
        }
        title={<span className="truncate">{project.name}</span>}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {due && <span title={formatDateTime(due)}>Due {formatRelative(due)}</span>}
            {tasks && (
              <span className="flex items-center gap-2">
                <span className="tabular-nums">{done} of {visible.length} done</span>
                {visible.length > 0 && (
                  <span className="h-1.5 w-24 overflow-hidden rounded-full bg-subtle" aria-hidden="true">
                    <span className="block h-full rounded-full bg-accent transition-[width]" style={{ width: `${(done / visible.length) * 100}%` }} />
                  </span>
                )}
              </span>
            )}
          </span>
        }
        actions={
          <>
            <button type="button" onClick={() => setEditing(true)} className={btnSecondary}>
              <PencilIcon className="h-3.5 w-3.5" /> Edit
            </button>
            <button type="button" onClick={removeProject} className={btnDanger}>
              <TrashIcon className="h-3.5 w-3.5" /> Delete
            </button>
          </>
        }
      >
        {project.description && <p className="mt-3 max-w-3xl whitespace-pre-line text-sm leading-relaxed text-fg-muted">{project.description}</p>}
        <div className="-mb-5 mt-4 flex gap-4" role="tablist" aria-label="Project views">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setSearchParams(id === 'board' ? {} : { tab: id }, { replace: true })}
              className={`-mb-px flex items-center gap-1.5 border-b-2 pb-2.5 text-sm transition-colors ${
                tab === id ? 'border-accent font-medium text-fg' : 'border-transparent text-fg-muted hover:text-fg'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {label}
            </button>
          ))}
        </div>
      </PageHeader>

      <div className="px-6 py-6 lg:px-8">
        {error && <p className={`${errorBox} mb-6`}>{error}</p>}
        {tab === 'board' ? (
          tasks === null ? (
            <div className="h-48" />
          ) : (
            <>
              <KanbanBoard
                items={visible}
                onMove={move}
                onOpen={setOpenTask}
                renderFooter={(status, label) => <AddTask status={status} label={label} onCreate={create} />}
              />
              <p className="mt-3 text-xs text-fg-subtle">Drag cards between columns to update them. Click a card to edit it or change its column.</p>
            </>
          )
        ) : (
          <ProjectNotes projectId={projectId} />
        )}
      </div>

      {editing && (
        <ProjectFormModal
          existing={project}
          onClose={() => setEditing(false)}
          onSaved={(saved) => {
            setEditing(false)
            setProject(saved)
          }}
        />
      )}
      {openTask && (
        <TaskModal
          task={openTask}
          onClose={() => setOpenTask(null)}
          onMove={async (task, status, index) => setTasks(await moveTask(task.id, status, index))}
          onSaved={() => {
            setOpenTask(null)
            loadTasks()
          }}
          onDelete={removeTask}
        />
      )}
    </>
  )
}
