// Outline icons on a 24px grid, 1.75 stroke - one consistent family across the app
function make(paths) {
  return function Icon({ className = 'h-4 w-4' }) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        {paths}
      </svg>
    )
  }
}

export const PlusIcon = make(<path d="M12 5v14M5 12h14" />)
export const ChevronLeftIcon = make(<path d="m15 18-6-6 6-6" />)
export const ChevronRightIcon = make(<path d="m9 18 6-6-6-6" />)
export const CloseIcon = make(<path d="M18 6 6 18M6 6l12 12" />)
export const CheckIcon = make(<path d="M20 6 9 17l-5-5" />)
export const DownloadIcon = make(<path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" />)
export const TrashIcon = make(<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />)
export const FileIcon = make(<><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /></>)
export const UploadIcon = make(<path d="M12 16V5m0 0-4 4m4-4 4 4M5 20h14" />)
export const HomeIcon = make(<path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />)
export const ListIcon = make(<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />)
export const CalendarIcon = make(<><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>)
export const BookIcon = make(<path d="M12 7c-1.7-1.4-4-2-7.5-2v13c3.5 0 5.8.6 7.5 2m0-13c1.7-1.4 4-2 7.5-2v13c-3.5 0-5.8.6-7.5 2m0-13v13" />)
export const SunIcon = make(<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>)
export const MoonIcon = make(<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />)
export const MonitorIcon = make(<><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>)
export const LogOutIcon = make(<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11" />)
export const BellIcon = make(<path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9ZM10 20a2 2 0 0 0 4 0" />)
export const VolumeIcon = make(<><path d="M11 5 6 9H3v6h3l5 4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /></>)
export const VolumeOffIcon = make(<><path d="M11 5 6 9H3v6h3l5 4z" /><path d="m16 9 6 6M22 9l-6 6" /></>)
export const NoteIcon = make(<path d="M5 4h14v11l-5 5H5zM14 20v-5h5M9 9h6M9 13h3" />)
export const PencilIcon = make(<path d="M4 20h4L19 9l-4-4L4 16v4ZM14 6l4 4" />)
export const FolderIcon = make(<path d="M3.5 7a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />)
export const BoardIcon = make(<><rect x="3.5" y="4" width="17" height="16" rx="2" /><path d="M9.5 4v16M14.5 4v16" /></>)
export const MoreIcon = make(<><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>)

// The app mark: an open book in a rounded square
export function Logo({ className = 'h-7 w-7' }) {
  return (
    <span className={`inline-flex items-center justify-center rounded-md bg-accent text-white ${className}`}>
      <BookIcon className="h-[60%] w-[60%]" />
    </span>
  )
}
