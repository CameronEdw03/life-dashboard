import { useCallback, useEffect, useState } from 'react'
import { BrowserRouter, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router'
import { clearToken, getMe, getToken, setUnauthorizedHandler } from './api'
import { ClassesProvider, useClasses } from './ClassesContext'
import ClassFormModal from './components/ClassFormModal'
import { ToastProvider, useToast } from './components/ToastProvider'
import { BookIcon, CalendarIcon, FolderIcon, HomeIcon, LogOutIcon, Logo, PlusIcon } from './components/icons'
import ReminderNotifier from './components/ReminderNotifier'
import SoundToggle from './components/SoundToggle'
import ThemeToggle from './components/ThemeToggle'
import { classColor, iconBtn, iconBtnSm, iconBtnXs } from './lib/ui'
import AuthPage from './pages/AuthPage'
import CalendarPage from './pages/CalendarPage'
import ClassDetailPage from './pages/ClassDetailPage'
import ClassesPage from './pages/ClassesPage'
import ProjectPage from './pages/ProjectPage'
import ProjectsPage from './pages/ProjectsPage'
import TodayPage from './pages/TodayPage'

export default function App() {
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(() => Boolean(getToken()))
  const [notice, setNotice] = useState('')

  const signOut = useCallback(() => {
    clearToken()
    setUser(null)
  }, [])

  // Any 401 from the API (token expired or invalid) lands back on the sign-in screen
  useEffect(() => {
    setUnauthorizedHandler(() => {
      signOut()
      setNotice('Your session expired. Please sign in again.')
    })
  }, [signOut])

  const loadUser = useCallback(async () => {
    try {
      setUser(await getMe())
      setNotice('')
    } catch (err) {
      // A 401 is handled above; anything else (API down) keeps the token for next time
      if (err.status !== 401) setNotice(err.message)
      setUser(null)
    } finally {
      setChecking(false)
    }
  }, [])

  // A token saved from an earlier visit may still be valid; ask the API who it belongs to
  useEffect(() => {
    if (getToken()) loadUser()
  }, [loadUser])

  if (checking) return <div className="min-h-screen bg-canvas" />

  return (
    <BrowserRouter>
      <ToastProvider>
        {user ? (
          // key resets all cached data if a different user signs in
          <ClassesProvider key={user.id}>
            <Shell user={user} onSignOut={signOut} />
          </ClassesProvider>
        ) : (
          <AuthPage onLoggedIn={loadUser} notice={notice} />
        )}
      </ToastProvider>
    </BrowserRouter>
  )
}

function Shell({ user, onSignOut: signOut }) {
  const { flushDeletes } = useToast()
  // Send any delete still waiting out its Undo window before the token is cleared
  const onSignOut = () => {
    flushDeletes()
    signOut()
  }
  return (
    <div className="flex min-h-screen bg-canvas text-fg">
      <Sidebar user={user} onSignOut={onSignOut} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileBar onSignOut={onSignOut} />
        <ReminderNotifier userId={user.id} />
        <main className="flex-1">
          <Routes>
            <Route path="/today" element={<TodayPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/classes" element={<ClassesPage />} />
            <Route path="/classes/:classId" element={<ClassDetailPage />} />
            <Route path="/projects" element={<ProjectsPage />} />
            <Route path="/classes/:classId/projects/:projectId" element={<ProjectPage />} />
            <Route path="*" element={<Navigate to="/today" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  )
}

const navItem = ({ isActive }) =>
  `flex h-8 items-center gap-2.5 rounded-md px-2 text-sm transition-colors ${
    isActive ? 'bg-subtle font-medium text-fg' : 'text-fg-muted hover:bg-subtle/60 hover:text-fg'
  }`

const mobileNavItem = ({ isActive }) =>
  `flex h-8 shrink-0 items-center rounded-md px-2.5 text-[13px] transition-colors ${
    isActive ? 'bg-subtle font-medium text-fg' : 'text-fg-muted hover:bg-subtle/60 hover:text-fg'
  }`

function Sidebar({ user, onSignOut }) {
  const { classes, reload } = useClasses()
  const [adding, setAdding] = useState(false)
  const navigate = useNavigate()

  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line bg-sidebar md:flex">
      <div className="flex h-14 items-center gap-2.5 px-4">
        <Logo className="h-6 w-6" />
        <span className="text-sm font-semibold tracking-tight">Study Companion</span>
      </div>

      <nav className="space-y-0.5 px-2 pt-2">
        <NavLink to="/today" className={navItem}>
          <HomeIcon /> Today
        </NavLink>
        <NavLink to="/calendar" className={navItem}>
          <CalendarIcon /> Calendar
        </NavLink>
        <NavLink to="/classes" end className={navItem}>
          <BookIcon /> Classes
        </NavLink>
        <NavLink to="/projects" className={navItem}>
          <FolderIcon /> Projects
        </NavLink>
      </nav>

      <div className="mt-6 flex min-h-0 flex-1 flex-col px-2">
        <div className="flex items-center justify-between px-2 pb-1">
          <span className="text-xs font-medium text-fg-subtle">Your classes</span>
          <button type="button" onClick={() => setAdding(true)} aria-label="New class" title="New class" className={iconBtnXs}>
            <PlusIcon className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="-mx-2 flex-1 space-y-0.5 overflow-y-auto px-2">
          {classes?.map((c) => (
            <NavLink key={c.id} to={`/classes/${c.id}`} className={navItem}>
              <span className={`ml-1 h-2 w-2 shrink-0 rounded-full ${classColor(c.id).dot}`} />
              <span className="truncate">{c.subject}</span>
            </NavLink>
          ))}
          {classes?.length === 0 && <p className="px-2 py-1 text-xs text-fg-subtle">No classes yet</p>}
        </div>
      </div>

      <div className="space-y-3 border-t border-line p-3">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs text-fg-muted">Theme</span>
          <ThemeToggle />
        </div>
        <div className="flex items-center justify-between px-1">
          <span className="text-xs text-fg-muted">Reminder sound</span>
          <SoundToggle />
        </div>
        <div className="flex items-center gap-2.5 px-1">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-subtle text-xs font-semibold uppercase text-fg-muted">
            {user.email[0]}
          </span>
          <span className="min-w-0 flex-1 truncate text-[13px] text-fg" title={user.email}>{user.email}</span>
          <button type="button" onClick={onSignOut} aria-label="Sign out" title="Sign out" className={iconBtnSm}>
            <LogOutIcon />
          </button>
        </div>
      </div>

      {adding && (
        <ClassFormModal
          onClose={() => setAdding(false)}
          onSaved={async (saved, uploadError) => {
            setAdding(false)
            await reload()
            navigate(`/classes/${saved.id}`, { state: { flash: uploadError } })
          }}
        />
      )}
    </aside>
  )
}

// Small screens: the sidebar collapses into a top bar
function MobileBar({ onSignOut }) {
  return (
    <div className="sticky top-0 z-30 border-b border-line bg-canvas md:hidden">
      <div className="flex h-12 items-center justify-between gap-2 px-3">
        <div className="flex items-center gap-2">
          <Logo className="h-6 w-6" />
          <span className="text-sm font-semibold tracking-tight">Study Companion</span>
        </div>
        <div className="flex items-center gap-0.5">
          <SoundToggle />
          <ThemeToggle />
          <button type="button" onClick={onSignOut} aria-label="Sign out" className={iconBtn}>
            <LogOutIcon />
          </button>
        </div>
      </div>
      <nav className="flex gap-0.5 overflow-x-auto px-2 pb-2 [scrollbar-width:none]">
        <NavLink to="/today" className={mobileNavItem}>Today</NavLink>
        <NavLink to="/calendar" className={mobileNavItem}>Calendar</NavLink>
        <NavLink to="/classes" className={mobileNavItem}>Classes</NavLink>
        <NavLink to="/projects" className={mobileNavItem}>Projects</NavLink>
      </nav>
    </div>
  )
}
