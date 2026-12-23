import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import {
  deleteClass,
  deleteSyllabus,
  downloadSyllabus,
  listClassAssignments,
  listClassProjects,
  listSyllabi,
  setAssignmentCompleted,
  uploadSyllabus,
} from '../api'
import { useClasses } from '../ClassesContext'
import AssignmentFormModal from '../components/AssignmentFormModal'
import AssignmentPanel from '../components/AssignmentPanel'
import { CompleteToggle, EmptyState, PageHeader } from '../components/common'
import ClassFormModal from '../components/ClassFormModal'
import ProjectFormModal from '../components/ProjectFormModal'
import { ChevronRightIcon, DownloadIcon, FileIcon, FolderIcon, ListIcon, PencilIcon, PlusIcon, TrashIcon } from '../components/icons'
import PasteAssignmentsModal from '../components/PasteAssignmentsModal'
import SyllabusPicker, { checkSyllabusFile, formatBytes } from '../components/SyllabusPicker'
import { useToast } from '../components/ToastProvider'
import { formatDateTime, formatRelative, formatShortDate, parseDate } from '../lib/dates'
import { badge, btnDanger, btnPrimary, btnSecondary, categoryLabel, classColor, errorBox, iconBtn, iconBtnSm } from '../lib/ui'

const FILTERS = { open: 'Open', done: 'Completed', all: 'All' }

export default function ClassDetailPage() {
  const classId = Number(useParams().classId)
  const { classes, reload: reloadClasses } = useClasses()
  const { scheduleDelete, isHidden, toast } = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const course = classes?.find((c) => c.id === classId)

  const [assignments, setAssignments] = useState(null)
  const [syllabi, setSyllabi] = useState([])
  const [projects, setProjects] = useState(null)
  const [creatingProject, setCreatingProject] = useState(false)
  const [filter, setFilter] = useState('open')
  const [error, setError] = useState(location.state?.flash ?? '')
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [pasting, setPasting] = useState(false)
  const [openId, setOpenId] = useState(null)
  const [file, setFile] = useState(null)
  const [uploading, setUploading] = useState(false)

  const loadAssignments = useCallback(
    () => listClassAssignments(classId).then(setAssignments).catch((err) => setError(err.message)),
    [classId],
  )
  const loadSyllabi = useCallback(() => listSyllabi(classId).then(setSyllabi).catch((err) => setError(err.message)), [classId])
  const loadProjects = useCallback(() => listClassProjects(classId).then(setProjects).catch((err) => setError(err.message)), [classId])

  useEffect(() => {
    loadAssignments()
    loadSyllabi()
    loadProjects()
  }, [loadAssignments, loadSyllabi, loadProjects])

  if (classes && !course) {
    return (
      <EmptyState
        title="Class not found"
        description="It may have been deleted."
        action={<Link to="/classes" className={btnSecondary}>Back to classes</Link>}
      />
    )
  }
  if (!course) return null

  // Deleting a class takes its assignments, reminders, notes and files with it, so the delete
  // waits out the Undo window before it's sent
  function removeClass() {
    navigate('/classes')
    scheduleDelete({
      key: `class:${classId}`,
      message: `Deleted ${course.subject} and everything in it`,
      run: () => deleteClass(classId),
      onDone: reloadClasses,
    })
  }

  async function toggle(a) {
    // Update the row right away; the server call follows
    setAssignments((list) => list.map((x) => (x.id === a.id ? { ...x, completed: !a.completed } : x)))
    try {
      await setAssignmentCompleted(a.id, !a.completed)
    } catch (err) {
      setError(err.message)
    }
    loadAssignments()
  }

  async function upload() {
    const problem = checkSyllabusFile(file)
    if (problem) return setError(problem)
    setUploading(true)
    setError('')
    try {
      await uploadSyllabus(classId, file)
      setFile(null)
      await loadSyllabi()
    } catch (err) {
      setError(err.message)
    } finally {
      setUploading(false)
    }
  }

  function removeSyllabus(s) {
    scheduleDelete({ key: `syllabus:${s.id}`, message: `Deleted ${s.original_filename}`, run: () => deleteSyllabus(s.id), onDone: loadSyllabi })
  }

  async function download(s) {
    try {
      await downloadSyllabus(s)
    } catch (err) {
      setError(err.message)
    }
  }

  const all = (assignments ?? []).filter((a) => !isHidden(`assignment:${a.id}`))
  const files = syllabi.filter((s) => !isHidden(`syllabus:${s.id}`))
  const projectList = (projects ?? []).filter((p) => !isHidden(`project:${p.id}`))
  const counts = { open: all.filter((a) => !a.completed).length, done: all.filter((a) => a.completed).length, all: all.length }
  const shown = all.filter((a) => (filter === 'all' ? true : filter === 'done' ? a.completed : !a.completed))
  const now = new Date()

  return (
    <>
      <PageHeader
        eyebrow={
          <nav className="flex items-center gap-1 text-[13px] text-fg-muted" aria-label="Breadcrumb">
            <Link to="/classes" className="hover:text-fg">Classes</Link>
            <ChevronRightIcon className="h-3.5 w-3.5 text-fg-subtle" />
            <span className="truncate text-fg">{course.subject}</span>
          </nav>
        }
        title={
          <>
            <span className={`h-3 w-3 shrink-0 rounded-full ${classColor(classId).dot}`} />
            <span className="truncate">{course.subject}</span>
          </>
        }
        subtitle={course.professor}
        actions={
          <>
            <button type="button" onClick={() => setEditing(true)} className={btnSecondary}>
              <PencilIcon className="h-3.5 w-3.5" /> Edit
            </button>
            <button type="button" onClick={removeClass} className={btnDanger}>
              <TrashIcon className="h-3.5 w-3.5" /> Delete
            </button>
          </>
        }
      />

      <div className="px-6 py-6 lg:px-8">
        {error && (
          <div className={`${errorBox} mb-6 flex items-start justify-between gap-3`}>
            <span>{error}</span>
            <button type="button" onClick={() => setError('')} className="shrink-0 text-xs font-medium hover:underline">Dismiss</button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-1" role="tablist" aria-label="Filter assignments">
                {Object.entries(FILTERS).map(([value, text]) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={filter === value}
                    onClick={() => setFilter(value)}
                    className={`flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm transition-colors ${
                      filter === value ? 'bg-subtle font-medium text-fg' : 'text-fg-muted hover:text-fg'
                    }`}
                  >
                    {text}
                    <span className="text-xs tabular-nums text-fg-subtle">{counts[value]}</span>
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setPasting(true)} className={btnSecondary}>
                  <ListIcon /> Paste list
                </button>
                <button type="button" onClick={() => setAdding(true)} className={btnPrimary}>
                  <PlusIcon /> New assignment
                </button>
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border border-line bg-surface">
              {assignments === null ? (
                <div className="h-32" />
              ) : shown.length === 0 ? (
                <EmptyState
                  title={filter === 'open' && all.length > 0 ? 'All caught up' : filter === 'done' ? 'Nothing completed yet' : 'No assignments yet'}
                  description={filter === 'open' && all.length > 0 ? 'Every assignment in this class is done.' : 'Add homework, quizzes, exams and projects for this class.'}
                />
              ) : (
                <ul className="divide-y divide-line">
                  {shown.map((a) => {
                    const due = parseDate(a.due_date)
                    const overdue = due && !a.completed && due < now
                    return (
                      <li key={a.id} className="flex items-center gap-3 pl-4 transition-colors hover:bg-subtle/50">
                        <CompleteToggle checked={a.completed} onChange={() => toggle(a)} label={`Mark ${a.title} ${a.completed ? 'not done' : 'done'}`} />
                        <button type="button" onClick={() => setOpenId(a.id)} className="flex min-w-0 flex-1 items-center gap-3 py-3 pr-4 text-left">
                          <span className={`min-w-0 flex-1 truncate text-sm ${a.completed ? 'text-fg-subtle line-through' : 'text-fg'}`}>{a.title}</span>
                          <span className={`${badge} hidden sm:inline-flex`}>{categoryLabel(a.category)}</span>
                          <span
                            className={`w-28 shrink-0 text-right text-[13px] tabular-nums ${overdue ? 'font-medium text-danger' : 'text-fg-muted'}`}
                            title={formatDateTime(due)}
                          >
                            {due ? (overdue ? `Overdue` : a.completed ? formatShortDate(due) : formatRelative(due)) : '—'}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </section>

          <div className="space-y-8">
            <section>
              <div className="mb-3 flex h-8 items-center justify-between">
                <h2 className="text-sm font-semibold text-fg">Projects</h2>
                <button type="button" onClick={() => setCreatingProject(true)} aria-label="New project" title="New project" className={iconBtnSm}>
                  <PlusIcon />
                </button>
              </div>
              {projects === null ? (
                <div className="h-16" />
              ) : projectList.length === 0 ? (
                <button
                  type="button"
                  onClick={() => setCreatingProject(true)}
                  className="flex w-full items-center gap-3 rounded-lg border border-dashed border-line-strong px-3 py-3 text-left transition-colors hover:border-fg-muted hover:bg-subtle/50"
                >
                  <FolderIcon className="h-5 w-5 shrink-0 text-fg-muted" />
                  <span>
                    <span className="block text-sm text-fg">Start a project</span>
                    <span className="block text-xs text-fg-muted">Task board and notes for group work or big assignments</span>
                  </span>
                </button>
              ) : (
                <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
                  {projectList.map((p) => {
                    const total = p.todo_count + p.in_progress_count + p.done_count
                    const projectDue = parseDate(p.due_date)
                    return (
                      <li key={p.id}>
                        <Link to={`/classes/${classId}/projects/${p.id}`} className="block px-3 py-2.5 transition-colors hover:bg-subtle/50">
                          <span className="flex items-center gap-2">
                            <FolderIcon className="h-4 w-4 shrink-0 text-fg-muted" />
                            <span className="min-w-0 flex-1 truncate text-sm text-fg">{p.name}</span>
                            {projectDue && (
                              <span className={`shrink-0 text-xs tabular-nums ${projectDue < now ? 'font-medium text-danger' : 'text-fg-muted'}`} title={formatDateTime(projectDue)}>
                                {formatShortDate(projectDue)}
                              </span>
                            )}
                          </span>
                          <span className="mt-2 flex items-center gap-2 pl-6">
                            <span className="h-1 flex-1 overflow-hidden rounded-full bg-subtle" aria-hidden="true">
                              <span className="block h-full rounded-full bg-accent" style={{ width: `${total ? (p.done_count / total) * 100 : 0}%` }} />
                            </span>
                            <span className="text-xs tabular-nums text-fg-muted">{total ? `${p.done_count}/${total}` : 'No tasks'}</span>
                          </span>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>

            <section>
              <h2 className="mb-3 flex h-8 items-center text-sm font-semibold text-fg">Syllabus</h2>
              <div className="space-y-3">
                {files.length > 0 && (
                  <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
                    {files.map((s) => (
                      <li key={s.id} className="flex items-center gap-3 py-2.5 pl-3 pr-1.5">
                        <FileIcon className="h-5 w-5 shrink-0 text-fg-muted" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm text-fg" title={s.original_filename}>{s.original_filename}</p>
                          <p className="text-xs tabular-nums text-fg-muted">
                            {formatBytes(s.size_bytes)} · {formatShortDate(parseDate(s.uploaded_at))}
                          </p>
                        </div>
                        <button type="button" onClick={() => download(s)} aria-label={`Download ${s.original_filename}`} title="Download" className={iconBtn}>
                          <DownloadIcon />
                        </button>
                        <button type="button" onClick={() => removeSyllabus(s)} aria-label={`Delete ${s.original_filename}`} title="Delete" className={`${iconBtn} hover:text-danger`}>
                          <TrashIcon />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <SyllabusPicker file={file} onChange={setFile} disabled={uploading} />
                {file && (
                  <button type="button" onClick={upload} disabled={uploading} className={`${btnPrimary} w-full`}>
                    {uploading ? 'Uploading…' : 'Upload'}
                  </button>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>

      {editing && (
        <ClassFormModal
          existing={course}
          onClose={() => setEditing(false)}
          onSaved={async () => {
            setEditing(false)
            await reloadClasses()
          }}
        />
      )}
      {adding && (
        <AssignmentFormModal
          classId={classId}
          onClose={() => setAdding(false)}
          onCreated={() => {
            setAdding(false)
            setFilter('open')
            loadAssignments()
          }}
        />
      )}
      {pasting && (
        <PasteAssignmentsModal
          classId={classId}
          onClose={() => setPasting(false)}
          onCreated={(count) => {
            setPasting(false)
            setFilter('open')
            toast({ message: `Added ${count} ${count === 1 ? 'assignment' : 'assignments'}` })
            loadAssignments()
          }}
        />
      )}
      {creatingProject && (
        <ProjectFormModal
          classId={classId}
          onClose={() => setCreatingProject(false)}
          onSaved={(project) => {
            setCreatingProject(false)
            navigate(`/classes/${classId}/projects/${project.id}`)
          }}
        />
      )}
      {openId && <AssignmentPanel assignmentId={openId} classes={classes} onClose={() => setOpenId(null)} onChanged={loadAssignments} />}
    </>
  )
}
