import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { listProjects, moveProject } from '../api'
import { useClasses } from '../ClassesContext'
import { EmptyState, PageHeader } from '../components/common'
import { FolderIcon, PlusIcon } from '../components/icons'
import KanbanBoard, { DueLabel } from '../components/KanbanBoard'
import ProjectFormModal from '../components/ProjectFormModal'
import { useToast } from '../components/ToastProvider'
import { applyMove, indexInColumn } from '../lib/board'
import { btnPrimary, classColor, errorBox } from '../lib/ui'

export default function ProjectsPage() {
  const { classes } = useClasses()
  const { isHidden, toast } = useToast()
  const navigate = useNavigate()
  const [projects, setProjects] = useState(null)
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(null)

  useEffect(() => {
    listProjects().then(setProjects).catch((err) => setError(err.message))
  }, [])

  const classById = new Map(classes?.map((c) => [c.id, c]))
  const visible = (projects ?? []).filter((p) => classById.has(p.class_id) && !isHidden(`project:${p.id}`))

  async function move(project, status, index) {
    if (status === project.status && index === indexInColumn(visible, project)) return
    const before = projects
    setProjects(applyMove(projects, project.id, status, index))
    try {
      setProjects(await moveProject(project.id, status, index))
    } catch (err) {
      setProjects(before)
      toast({ message: `Couldn’t move “${project.name}”: ${err.message}`, tone: 'error', duration: 6000 })
    }
  }

  const open = (p) => navigate(`/classes/${p.class_id}/projects/${p.id}`)
  const noClasses = classes?.length === 0

  return (
    <>
      <PageHeader
        title="Projects"
        subtitle={visible.length ? `${visible.length} ${visible.length === 1 ? 'project' : 'projects'} across your classes` : undefined}
        actions={
          visible.length > 0 && (
            <button type="button" onClick={() => setCreating('todo')} className={btnPrimary}>
              <PlusIcon /> New project
            </button>
          )
        }
      />

      <div className="px-6 py-6 lg:px-8">
        {error && <p className={errorBox}>{error}</p>}

        {projects && classes && visible.length === 0 && (
          <div className="rounded-lg border border-dashed border-line-strong">
            <EmptyState
              icon={<FolderIcon />}
              title="No projects yet"
              description={
                noClasses
                  ? 'Projects belong to a class. Add a class first, then start a project for it.'
                  : 'Track a big assignment from start to finish, with its own task board and notes.'
              }
              action={
                noClasses ? (
                  <Link to="/classes" className={btnPrimary}>Go to classes</Link>
                ) : (
                  <button type="button" onClick={() => setCreating('todo')} className={btnPrimary}>
                    <PlusIcon /> New project
                  </button>
                )
              }
            />
          </div>
        )}

        {visible.length > 0 && (
          <>
            <KanbanBoard
              items={visible}
              onMove={move}
              onOpen={open}
              renderCard={(p) => <ProjectCard project={p} course={classById.get(p.class_id)} />}
              renderFooter={(status) => (
                <button
                  type="button"
                  onClick={() => setCreating(status)}
                  className="mt-1.5 flex h-8 items-center gap-1.5 rounded-md px-2 text-[13px] text-fg-muted transition-colors hover:bg-surface hover:text-fg"
                >
                  <PlusIcon className="h-3.5 w-3.5" /> Add project
                </button>
              )}
            />
            <p className="mt-3 text-xs text-fg-subtle">Drag projects between columns to track where each one stands. Click one to open its board and notes.</p>
          </>
        )}
      </div>

      {creating && (
        <ProjectFormModal
          status={creating}
          onClose={() => setCreating(null)}
          onSaved={(saved) => {
            setCreating(null)
            setProjects((list) => [...(list ?? []), saved])
          }}
        />
      )}
    </>
  )
}

function ProjectCard({ project, course }) {
  const total = project.todo_count + project.in_progress_count + project.done_count
  const done = project.status === 'done'
  return (
    <>
      <span className="flex items-center gap-1.5 text-xs text-fg-muted">
        <span className={`h-2 w-2 shrink-0 rounded-full ${classColor(project.class_id).dot}`} />
        <span className="truncate">{course?.subject}</span>
      </span>
      <span className={`mt-1 block break-words text-sm font-medium ${done ? 'text-fg-muted' : 'text-fg'}`}>{project.name}</span>
      {project.description && <span className="mt-1 line-clamp-2 block text-xs leading-relaxed text-fg-muted">{project.description}</span>}
      <span className="mt-2.5 flex items-center gap-2">
        <span className="h-1 flex-1 overflow-hidden rounded-full bg-subtle">
          <span className="block h-full rounded-full bg-accent" style={{ width: `${total ? (project.done_count / total) * 100 : 0}%` }} />
        </span>
        <span className="text-xs tabular-nums text-fg-muted">{total ? `${project.done_count}/${total} tasks` : 'No tasks'}</span>
      </span>
      <DueLabel date={project.due_date} done={done} />
    </>
  )
}
