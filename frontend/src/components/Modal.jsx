import { useEffect, useRef } from 'react'
import { CloseIcon } from './icons'
import { iconBtn } from '../lib/ui'

// A centered dialog, or a right-hand side panel (variant="panel").
// Closes on Escape or a click on the backdrop; returns focus to where it was.
export default function Modal({ title, description, onClose, children, variant = 'dialog', size = 'md' }) {
  const panelRef = useRef(null)
  // Keep the latest onClose in a ref so the setup below runs once, not on every parent render
  // (re-running it would steal focus back to the first field while the user types)
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })

  useEffect(() => {
    const onKey = (e) => {
      // Only the top-most dialog handles Escape (a confirm can open over a panel)
      const dialogs = document.querySelectorAll('[role="dialog"], [role="alertdialog"]')
      if (e.key === 'Escape' && dialogs[dialogs.length - 1] === panelRef.current) closeRef.current()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.activeElement
    // Dialogs focus their first field; the side panel focuses itself so nothing is edited by accident
    const first = variant === 'panel' ? null : panelRef.current?.querySelector('[data-autofocus], input:not([type=hidden]):not([type=file]), textarea, select')
    ;(first ?? panelRef.current)?.focus()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      previous?.focus?.()
    }
  }, [])

  const isPanel = variant === 'panel'
  const width = { sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-lg', xl: 'max-w-3xl' }[size]

  return (
    <div
      className={`fixed inset-0 z-50 flex animate-fade-in bg-black/40 dark:bg-black/60 ${
        isPanel ? 'justify-end' : 'items-start justify-center overflow-y-auto p-4 pt-[12vh]'
      }`}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={
          isPanel
            ? 'flex h-full w-full max-w-lg animate-slide-in flex-col border-l border-line bg-surface shadow-xl outline-none'
            : `w-full ${width} animate-pop-in rounded-lg border border-line bg-surface shadow-xl outline-none`
        }
      >
        {!isPanel && (
          <div className="flex items-start justify-between gap-4 px-5 pt-5">
            <div>
              <h2 className="text-base font-semibold text-fg">{title}</h2>
              {description && <p className="mt-1 text-sm text-fg-muted">{description}</p>}
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className={`${iconBtn} -mr-1.5 -mt-1`}>
              <CloseIcon />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  )
}

// Standard dialog layout pieces, so every form dialog lines up the same way
export const ModalBody = ({ children, className = '' }) => <div className={`space-y-4 px-5 py-4 ${className}`}>{children}</div>
export const ModalFooter = ({ children }) => (
  <div className="flex justify-end gap-2 border-t border-line bg-subtle/50 px-5 py-3 rounded-b-lg">{children}</div>
)
