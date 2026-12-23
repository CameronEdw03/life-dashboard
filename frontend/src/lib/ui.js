// Shared class strings built on the design tokens in index.css

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-1 focus-visible:ring-offset-canvas'

// Form fields. Each size sets its own height and padding (never override one size with another:
// Tailwind decides conflicting utilities by stylesheet order, not by the order in className)
const field =
  'block w-full rounded-md border border-line-strong bg-surface text-sm text-fg placeholder:text-fg-subtle transition-colors focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 disabled:opacity-50'

export const input = `${field} h-9 px-3`
export const inputLg = `${field} h-10 px-3`
export const inputSm = `${field} h-8 px-2.5`
export const textarea = `${field} resize-none px-3 py-2 leading-relaxed`
export const select = `${field} select-chevron h-9 pl-3 pr-8`
export const selectSm = `${field} select-chevron h-8 pl-2.5 pr-8`

export const label = 'mb-1.5 block text-[13px] font-medium text-fg'

// Buttons: a variant (look) plus a size. Sizes are separate strings for the same reason as fields.
const btnBase = `inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 ${focusRing}`
const md = 'h-9 px-3 text-sm'
const sm = 'h-7 px-2.5 text-xs'
const compact = 'h-8 px-2.5 text-sm'
const lg = 'h-10 px-4 text-sm'

const primary = 'bg-accent text-white hover:bg-accent-hover'
const secondary = 'border border-line-strong bg-surface text-fg hover:bg-subtle'
const ghost = 'text-fg-muted hover:bg-subtle hover:text-fg'

export const btnPrimary = `${btnBase} ${md} ${primary}`
export const btnPrimarySm = `${btnBase} ${sm} ${primary}`
export const btnPrimaryLg = `${btnBase} ${lg} ${primary}`
export const btnSecondary = `${btnBase} ${md} ${secondary}`
export const btnSecondaryCompact = `${btnBase} ${compact} ${secondary}`
export const btnGhost = `${btnBase} ${md} ${ghost}`
export const btnGhostSm = `${btnBase} ${sm} ${ghost}`
export const btnDanger = `${btnBase} ${md} text-danger hover:bg-danger-soft`

const iconBase = `inline-flex shrink-0 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-subtle hover:text-fg ${focusRing}`
export const iconBtn = `${iconBase} h-8 w-8`
export const iconBtnSm = `${iconBase} h-7 w-7`
export const iconBtnXs = `${iconBase} h-6 w-6`

export const card = 'rounded-lg border border-line bg-surface'
export const muted = 'text-fg-muted'
export const sectionTitle = 'text-sm font-semibold text-fg'

export const errorBox = 'rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger'

export const badge = 'inline-flex items-center rounded border border-line px-1.5 py-px text-[11px] font-medium text-fg-muted'

// Each class gets a stable color (by id) to tell them apart on the calendar.
// Written out in full so Tailwind finds the class names when it scans the source.
const CLASS_COLORS = [
  { dot: 'bg-blue-500', text: 'text-blue-600 dark:text-blue-400' },
  { dot: 'bg-emerald-500', text: 'text-emerald-600 dark:text-emerald-400' },
  { dot: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-400' },
  { dot: 'bg-violet-500', text: 'text-violet-600 dark:text-violet-400' },
  { dot: 'bg-rose-500', text: 'text-rose-600 dark:text-rose-400' },
  { dot: 'bg-cyan-500', text: 'text-cyan-600 dark:text-cyan-400' },
  { dot: 'bg-orange-500', text: 'text-orange-600 dark:text-orange-400' },
  { dot: 'bg-slate-500', text: 'text-slate-600 dark:text-slate-400' },
]

export const classColor = (classId) => CLASS_COLORS[(classId ?? 0) % CLASS_COLORS.length]

export const CATEGORIES = ['homework', 'quiz', 'exam', 'project', 'reading', 'other']
export const categoryLabel = (c) => c.charAt(0).toUpperCase() + c.slice(1)

// Kanban columns, in board order. `status` matches the API's TaskStatus values.
export const TASK_COLUMNS = [
  { status: 'todo', label: 'To do' },
  { status: 'in_progress', label: 'In progress' },
  { status: 'done', label: 'Done' },
]
