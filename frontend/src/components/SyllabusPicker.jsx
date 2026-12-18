import { useRef, useState } from 'react'
import { FileIcon, UploadIcon } from './icons'

const MAX_BYTES = 10 * 1024 * 1024
const ALLOWED = ['.pdf', '.docx']

// eslint-disable-next-line react-refresh/only-export-components
export const formatBytes = (bytes) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`

// Same rules as the API, checked first so the user doesn't wait for an upload to be refused
// eslint-disable-next-line react-refresh/only-export-components
export function checkSyllabusFile(file) {
  const name = file.name.toLowerCase()
  if (!ALLOWED.some((ext) => name.endsWith(ext))) return 'Only .pdf and .docx files are allowed.'
  if (file.size > MAX_BYTES) return 'The file is larger than 10 MB.'
  if (file.size === 0) return 'The file is empty.'
  return null
}

// Click-or-drop file box
export default function SyllabusPicker({ file, onChange, disabled }) {
  const inputRef = useRef(null)
  const [dragging, setDragging] = useState(false)

  function onDrop(e) {
    e.preventDefault()
    setDragging(false)
    const dropped = e.dataTransfer.files?.[0]
    if (dropped && !disabled) onChange(dropped)
  }

  const hiddenInput = (
    <input
      ref={inputRef}
      type="file"
      accept=".pdf,.docx"
      className="hidden"
      disabled={disabled}
      onChange={(e) => {
        onChange(e.target.files?.[0] ?? null)
        e.target.value = ''
      }}
    />
  )

  if (file) {
    return (
      <div className="flex items-center gap-3 rounded-md border border-line bg-subtle/40 px-3 py-2.5">
        {hiddenInput}
        <FileIcon className="h-5 w-5 shrink-0 text-fg-muted" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-fg">{file.name}</p>
          <p className="text-xs text-fg-muted tabular-nums">{formatBytes(file.size)}</p>
        </div>
        <button type="button" onClick={() => onChange(null)} disabled={disabled} className="text-xs font-medium text-fg-muted hover:text-fg">
          Remove
        </button>
      </div>
    )
  }

  // The file input sits next to the button, not inside it: a click on it would bubble back to the button
  return (
    <>
    {hiddenInput}
    <button
      type="button"
      onClick={() => inputRef.current?.click()}
      disabled={disabled}
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      className={`flex w-full flex-col items-center rounded-md border border-dashed px-4 py-5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 ${
        dragging ? 'border-accent bg-accent-soft' : 'border-line-strong hover:border-fg-subtle hover:bg-subtle/50'
      }`}
    >
      <UploadIcon className="mb-2 h-5 w-5 text-fg-subtle" />
      <span className="text-sm text-fg">
        <span className="font-medium text-accent-fg">Choose a file</span> or drag it here
      </span>
      <span className="mt-0.5 text-xs text-fg-muted">PDF or Word, up to 10 MB</span>
    </button>
    </>
  )
}
