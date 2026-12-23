// All backend calls go to /api, which the Vite dev proxy (locally) or the Ingress (in Kubernetes)
// forwards to FastAPI. Same origin as the page, so no CORS is needed.
// Deletes use keepalive so a delete that's waiting out its Undo window still completes if the tab closes
const API_BASE = import.meta.env.VITE_API_BASE ?? '/api'
const TOKEN_KEY = 'token'

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token)
export const clearToken = () => localStorage.removeItem(TOKEN_KEY)

// App registers a handler so any expired/invalid token sends the user back to sign in
let onUnauthorized = () => {}
export const setUnauthorizedHandler = (handler) => {
  onUnauthorized = handler
}

// FastAPI returns errors as {"detail": "text"} or, for validation (422), {"detail": [{msg, loc}, ...]}
function errorMessage(body, status) {
  const detail = body?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail) && detail.length > 0) {
    return detail
      .map((d) => {
        const field = d.loc?.[d.loc.length - 1]
        const msg = (d.msg ?? '').replace(/^Value error, /, '')
        return field && field !== 'body' ? `${field}: ${msg}` : msg
      })
      .join('. ')
  }
  if (status === 413) return 'That file is too large.'
  if (status >= 500) return 'The server had a problem. Please try again.'
  return `Request failed (${status})`
}

async function send(path, { auth = true, headers = {}, ...options } = {}) {
  const token = getToken()
  let response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        ...(auth && token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
    })
  } catch {
    throw new ApiError(0, "Can't reach the server. Check that the API is running.")
  }

  if (!response.ok) {
    const body = await response.json().catch(() => null)
    if (response.status === 401 && auth) onUnauthorized()
    throw new ApiError(response.status, errorMessage(body, response.status))
  }
  return response
}

async function request(path, options) {
  const response = await send(path, options)
  if (response.status === 204) return null
  return response.json()
}

const json = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

const query = (params) => {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null)
  return entries.length ? `?${new URLSearchParams(entries)}` : ''
}

// ---------- auth ----------

export const signUp = (email, password) => request('/auth/signup', { auth: false, ...json('POST', { email, password }) })

// The login route uses the OAuth2 password form: URL-encoded, with the email in "username"
export async function logIn(email, password) {
  const data = await request('/auth/login', {
    auth: false,
    method: 'POST',
    body: new URLSearchParams({ username: email, password }),
  })
  setToken(data.access_token)
  return data
}

export const getMe = () => request('/auth/me')

// ---------- classes ----------

export const listClasses = () => request('/classes')
export const getClass = (id) => request(`/classes/${id}`)
export const createClass = (data) => request('/classes', json('POST', data))
export const updateClass = (id, data) => request(`/classes/${id}`, json('PATCH', data))
export const deleteClass = (id) => request(`/classes/${id}`, { method: 'DELETE', keepalive: true })

// ---------- syllabus ----------

export const listSyllabi = (classId) => request(`/classes/${classId}/syllabus`)
export const deleteSyllabus = (id) => request(`/syllabus/${id}`, { method: 'DELETE', keepalive: true })

export function uploadSyllabus(classId, file) {
  const form = new FormData()
  form.append('file', file)
  return request(`/classes/${classId}/syllabus`, { method: 'POST', body: form })
}

// The download needs the Authorization header, so a plain <a href> won't work: fetch it, then save the blob
export async function downloadSyllabus(syllabus) {
  const response = await send(`/syllabus/${syllabus.id}/download`)
  const url = URL.createObjectURL(await response.blob())
  const link = document.createElement('a')
  link.href = url
  link.download = syllabus.original_filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// ---------- assignments ----------

export const listAssignments = ({ start, end } = {}) => request(`/assignments${query({ start, end })}`)
export const listClassAssignments = (classId) => request(`/classes/${classId}/assignments`)
export const upcomingAssignments = (days = 14) => request(`/assignments/upcoming${query({ days })}`)
export const getAssignment = (id) => request(`/assignments/${id}`)
export const createAssignment = (classId, data) => request(`/classes/${classId}/assignments`, json('POST', data))
export const updateAssignment = (id, data) => request(`/assignments/${id}`, json('PATCH', data))
export const deleteAssignment = (id) => request(`/assignments/${id}`, { method: 'DELETE', keepalive: true })
export const setAssignmentCompleted = (id, completed) =>
  request(`/assignments/${id}/${completed ? 'complete' : 'incomplete'}`, { method: 'PATCH' })

// ---------- reminders ----------

export const listReminders = (assignmentId) => request(`/assignments/${assignmentId}/reminders`)
export const addReminder = (assignmentId, minutesBefore) =>
  request(`/assignments/${assignmentId}/reminders`, json('POST', { minutes_before: minutesBefore }))
export const deleteReminder = (id) => request(`/reminders/${id}`, { method: 'DELETE', keepalive: true })
export const listSentReminders = (since) => request(`/reminders/sent${query({ since })}`)

// ---------- notes ----------

export const listNotes = (assignmentId) => request(`/assignments/${assignmentId}/notes`)
export const addNote = (assignmentId, body) => request(`/assignments/${assignmentId}/notes`, json('POST', { body }))
export const updateNote = (id, body) => request(`/notes/${id}`, json('PATCH', { body }))
export const deleteNote = (id) => request(`/notes/${id}`, { method: 'DELETE', keepalive: true })

// ---------- projects ----------

export const listProjects = () => request('/projects')
export const listClassProjects = (classId) => request(`/classes/${classId}/projects`)
export const getProject = (id) => request(`/projects/${id}`)
export const createProject = (classId, data) => request(`/classes/${classId}/projects`, json('POST', data))
export const updateProject = (id, data) => request(`/projects/${id}`, json('PATCH', data))
export const moveProject = (id, status, index) => request(`/projects/${id}/move`, json('POST', { status, index }))
export const deleteProject = (id) => request(`/projects/${id}`, { method: 'DELETE', keepalive: true })

// ---------- project tasks (kanban) ----------

export const listTasks = (projectId) => request(`/projects/${projectId}/tasks`)
export const createTask = (projectId, data) => request(`/projects/${projectId}/tasks`, json('POST', data))
export const updateTask = (id, data) => request(`/tasks/${id}`, json('PATCH', data))
// Returns the whole board after the move, already renumbered by the server
export const moveTask = (id, status, index) => request(`/tasks/${id}/move`, json('POST', { status, index }))
export const deleteTask = (id) => request(`/tasks/${id}`, { method: 'DELETE', keepalive: true })
export const dueTasks = (days = 7) => request(`/tasks/due${query({ days })}`)

// ---------- project notes ----------

export const listProjectNotes = (projectId) => request(`/projects/${projectId}/notes`)
export const createProjectNote = (projectId, data = {}) => request(`/projects/${projectId}/notes`, json('POST', data))
export const updateProjectNote = (id, data) => request(`/project-notes/${id}`, json('PATCH', data))
export const deleteProjectNote = (id) => request(`/project-notes/${id}`, { method: 'DELETE', keepalive: true })
