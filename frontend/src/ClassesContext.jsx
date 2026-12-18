import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { listClasses } from './api'

// The class list is needed on every page (names and colors on the calendar, the class picker),
// so it's loaded once here and refreshed after any change
const ClassesContext = createContext(null)

export function ClassesProvider({ children }) {
  const [classes, setClasses] = useState(null)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    try {
      setClasses(await listClasses())
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    reload()
  }, [reload])

  return <ClassesContext.Provider value={{ classes, error, reload }}>{children}</ClassesContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export const useClasses = () => useContext(ClassesContext)
