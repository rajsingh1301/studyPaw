import { useEffect, useState } from 'react'

interface Toast {
  id: number
  message: string
}

/** Friendly text for an error from an IPC call or elsewhere. */
export function friendly(err: unknown): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : ''
  const msg = raw.replace(/^Error invoking remote method '[^']+': (Error: )?/, '').trim()
  if (!msg) return 'Something went wrong. Please try again.'
  if (/ENOSPC|EACCES|EPERM/.test(msg)) return "StudyPaw couldn't save your data. Check that your disk isn't full."
  return msg
}

/** Shows failed actions (unhandled promise rejections) as small dismissible notes. */
export function Toasts() {
  const [toasts, setToasts] = useState<Toast[]>([])

  useEffect(() => {
    let next = 1
    const onRejection = (e: PromiseRejectionEvent) => {
      e.preventDefault()
      const toast = { id: next++, message: friendly(e.reason) }
      setToasts((t) => [...t.slice(-2), toast])
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== toast.id)), 6000)
    }
    window.addEventListener('unhandledrejection', onRejection)
    return () => window.removeEventListener('unhandledrejection', onRejection)
  }, [])

  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="toast">
          <span>{t.message}</span>
          <button className="toast-x" aria-label="Dismiss" onClick={() => setToasts((all) => all.filter((x) => x.id !== t.id))}>
            ×
          </button>
        </div>
      ))}
    </div>
  )
}
