import { createContext, useCallback, useContext, useRef, useState } from 'react'
import { btnDangerSolid, btnPrimary, btnSecondary } from '../lib/ui'
import Modal, { ModalFooter } from './Modal'

// A styled replacement for window.confirm:
//   const confirm = useConfirm()
//   if (await confirm({ title: 'Delete?', message: '...', confirmLabel: 'Delete', danger: true })) ...
const ConfirmContext = createContext(null)

export function ConfirmProvider({ children }) {
  const [request, setRequest] = useState(null)
  const resolveRef = useRef(null)

  const confirm = useCallback(
    (options) =>
      new Promise((resolve) => {
        resolveRef.current = resolve
        setRequest(options)
      }),
    [],
  )

  const finish = (answer) => {
    resolveRef.current?.(answer)
    resolveRef.current = null
    setRequest(null)
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {request && (
        <Modal title={request.title} description={request.message} onClose={() => finish(false)} size="sm">
          <div className="h-4" />
          <ModalFooter>
            <button type="button" onClick={() => finish(false)} className={btnSecondary}>Cancel</button>
            <button type="button" data-autofocus onClick={() => finish(true)} className={request.danger ? btnDangerSolid : btnPrimary}>
              {request.confirmLabel ?? 'Confirm'}
            </button>
          </ModalFooter>
        </Modal>
      )}
    </ConfirmContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useConfirm = () => useContext(ConfirmContext)
