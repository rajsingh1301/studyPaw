import { useEffect, useState } from 'react'
import { IPC } from '@shared/ipc'

/**
 * macOS: without the Screen Recording permission StudyPaw only sees app names
 * (e.g. "Google Chrome"), not what's in them, so it can't spot YouTube in a
 * browser. Tell the user and link straight to the setting.
 */
export function PermissionNotice() {
  const [titlesOk, setTitlesOk] = useState<boolean | null>(null)

  useEffect(() => {
    void window.studypaw.invoke<boolean | null>(IPC.detection.titlesAvailable).then(setTitlesOk)
    return window.studypaw.on<boolean>(IPC.detection.titlesChanged, setTitlesOk)
  }, [])

  if (titlesOk !== false) return null
  return (
    <div className="notice warn perm-notice" role="alert">
      <strong>Your pup can't see what you're watching.</strong> macOS needs the <em>Screen Recording</em> permission so
      StudyPaw can read window titles (it never records your screen). Turn on StudyPaw there, then quit and reopen the app.
      <div className="row-actions">
        <button className="btn small primary" onClick={() => void window.studypaw.invoke(IPC.detection.openPermissionSettings)}>
          Open Screen Recording settings
        </button>
      </div>
    </div>
  )
}
