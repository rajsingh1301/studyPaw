import { useEffect, useState } from 'react'
import { IPC } from '@shared/ipc'
import type { AllowResult, DistractionEvent } from '@shared/types'
import { useTimer } from '../timer/useTimer'
import './override.css'

/** True when the window title says nothing beyond the app/site name (e.g. "YouTube"). */
function bareTitle(e: DistractionEvent): boolean {
  const title = e.window.title.trim().toLowerCase()
  const app = e.window.app.trim().toLowerCase()
  return !title || title === app || /^(youtube|reddit|instagram|tiktok|netflix|twitch)$/.test(title)
}

/** "This is for study" on Home: allows the last window for this session and calms the pup. */
export function StudyOverrideButton() {
  const timer = useTimer()
  const [open, setOpen] = useState<DistractionEvent | null>(null)
  const [result, setResult] = useState<AllowResult | null>(null)

  useEffect(
    () =>
      window.studypaw.on<DistractionEvent>(IPC.distraction.event, (e) => {
        setOpen(e.endedAt ? null : e)
        if (!e.endedAt) setResult(null)
      }),
    []
  )
  // Forget the open distraction when the study phase ends.
  useEffect(() => {
    if (timer?.phase !== 'study') setOpen(null)
  }, [timer?.phase])

  if (timer?.phase !== 'study') return null

  async function allow() {
    setResult(await window.studypaw.invoke<AllowResult>(IPC.pet.allowCurrent))
  }

  return (
    <div className={open ? 'override alert' : 'override'}>
      {open && (
        <div className="override-what">
          Your pup thinks <strong>{open.window.title || open.window.app}</strong> is a distraction.
          {bareTitle(open) && (
            <div className="override-hint">
              This window doesn't show which video or page is open (apps like the YouTube app hide it), so your pup
              can't tell a lecture from fun. Watch in a browser tab instead, or press the button if it's for study.
            </div>
          )}
        </div>
      )}
      <button className="btn override-btn" onClick={() => void allow()}>
        🐾 This is for study
      </button>
      {result?.ok && (
        <div className="override-done">
          Got it — “{result.title}” is allowed for the rest of this session.
        </div>
      )}
      {result && !result.ok && <div className="override-fail">{result.message}</div>}
    </div>
  )
}
