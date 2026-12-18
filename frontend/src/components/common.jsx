import { CheckIcon } from './icons'

// Top of every page: title (and optional line above/below it) on the left, actions on the right
export function PageHeader({ eyebrow, title, subtitle, actions, children }) {
  return (
    <header className="border-b border-line px-6 py-5 lg:px-8">
      {eyebrow && <div className="mb-2">{eyebrow}</div>}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2.5 truncate text-xl font-semibold tracking-tight text-fg">{title}</h1>
          {subtitle && <p className="mt-0.5 text-sm text-fg-muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
      {children}
    </header>
  )
}

// Round "done" checkbox used in lists
export function CompleteToggle({ checked, onChange, label, size = 'md' }) {
  const box = size === 'sm' ? 'h-4 w-4' : 'h-[18px] w-[18px]'
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`flex ${box} shrink-0 items-center justify-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
        checked ? 'border-accent bg-accent text-white' : 'border-line-strong hover:border-fg-muted'
      }`}
    >
      {checked && <CheckIcon className="h-2.5 w-2.5 [stroke-width:3]" />}
    </button>
  )
}

export function EmptyState({ icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      {icon && <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-subtle text-fg-muted">{icon}</div>}
      <h2 className="text-sm font-semibold text-fg">{title}</h2>
      {description && <p className="mt-1 max-w-xs text-sm text-fg-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
