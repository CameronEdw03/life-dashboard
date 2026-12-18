import { useSyncExternalStore } from 'react'
import { MonitorIcon, MoonIcon, SunIcon } from './icons'

const OPTIONS = [
  { value: 'light', label: 'Light', Icon: SunIcon },
  { value: 'dark', label: 'Dark', Icon: MoonIcon },
  { value: 'system', label: 'System', Icon: MonitorIcon },
]

// One shared theme store, so every switcher on screen shows the same choice.
// "system" follows the OS setting live; light/dark are saved in localStorage.
const media = window.matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set()
let theme = localStorage.getItem('theme') ?? 'system'

function apply() {
  const dark = theme === 'dark' || (theme === 'system' && media.matches)
  document.documentElement.classList.toggle('dark', dark)
}

media.addEventListener('change', apply)

function setTheme(next) {
  theme = next
  if (next === 'system') localStorage.removeItem('theme')
  else localStorage.setItem('theme', next)
  apply()
  listeners.forEach((l) => l())
}

const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export default function ThemeToggle() {
  const current = useSyncExternalStore(subscribe, () => theme)

  return (
    <div role="radiogroup" aria-label="Theme" className="inline-flex rounded-md border border-line bg-surface p-0.5">
      {OPTIONS.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={current === value}
          title={label}
          onClick={() => setTheme(value)}
          className={`inline-flex h-6 w-7 items-center justify-center rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
            current === value ? 'bg-subtle text-fg' : 'text-fg-subtle hover:text-fg'
          }`}
        >
          <Icon className="h-3.5 w-3.5" />
          <span className="sr-only">{label}</span>
        </button>
      ))}
    </div>
  )
}
