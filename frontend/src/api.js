// All backend calls go to /api, which the Vite dev proxy (locally) or the Ingress (in Kubernetes)
// forwards to FastAPI. Same origin as the page, so no CORS is needed.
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
  if (status >= 500) return 'The server had a problem. Please try again.'
  return `Request failed (${status})`
}

async function request(path, { auth = true, headers = {}, ...options } = {}) {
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

  if (response.status === 204) return null
  const body = await response.json().catch(() => null)
  if (!response.ok) throw new ApiError(response.status, errorMessage(body, response.status))
  return body
}

export function signUp(email, password) {
  return request('/auth/signup', {
    auth: false,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
}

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
export const getClasses = () => request('/classes')
