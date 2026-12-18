// The API sends UTC timestamps. Postgres includes the offset; treat any value without one as UTC.
export function parseDate(value) {
  if (!value) return null
  const hasZone = /([zZ]|[+-]\d\d:?\d\d)$/.test(value)
  return new Date(hasZone ? value : `${value}Z`)
}

const pad = (n) => String(n).padStart(2, '0')

// <input type="datetime-local"> works in local time with no zone: "2027-01-05T23:59"
export function toLocalInput(date) {
  if (!date) return ''
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

// ...and the API requires a zone, so convert the local value to UTC ISO
export const fromLocalInput = (value) => (value ? new Date(value).toISOString() : null)

export const dayKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

export const isSameDay = (a, b) => dayKey(a) === dayKey(b)

export function startOfDay(date) {
  const d = new Date(date)
  d.setHours(0, 0, 0, 0)
  return d
}

export function addDays(date, days) {
  const d = new Date(date)
  d.setDate(d.getDate() + days)
  return d
}

// 6 weeks x 7 days, starting on the Sunday on or before the 1st, so every month fits
export function monthGrid(year, month) {
  const first = new Date(year, month, 1)
  const start = addDays(first, -first.getDay())
  return Array.from({ length: 42 }, (_, i) => addDays(start, i))
}

const dateTimeFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })
const shortDateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

export const formatDateTime = (date) => (date ? dateTimeFormat.format(date) : '')
export const formatTime = (date) => (date ? timeFormat.format(date) : '')
export const formatShortDate = (date) => (date ? shortDateFormat.format(date) : '')

// "in 3 days", "tomorrow", "2 hours ago" - for due dates
const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
export function formatRelative(date, now = new Date()) {
  if (!date) return ''
  const minutes = Math.round((date - now) / 60000)
  if (Math.abs(minutes) < 60) return relative.format(minutes, 'minute')
  const hours = Math.round(minutes / 60)
  if (Math.abs(hours) < 24) return relative.format(hours, 'hour')
  const days = Math.round((startOfDay(date) - startOfDay(now)) / 86400000)
  return relative.format(days, 'day')
}

// 1440 -> "1 day", 90 -> "1 hr 30 min"
export function formatDuration(minutes) {
  const parts = []
  const days = Math.floor(minutes / 1440)
  const hours = Math.floor((minutes % 1440) / 60)
  const mins = minutes % 60
  if (days) parts.push(`${days} ${days === 1 ? 'day' : 'days'}`)
  if (hours) parts.push(`${hours} hr`)
  if (mins) parts.push(`${mins} min`)
  return parts.join(' ') || '0 min'
}

// Quick reminder choices (minutes before the due date), shared by the new-assignment form and the panel
export const REMINDER_PRESETS = [15, 60, 180, 1440, 2880, 10080]
