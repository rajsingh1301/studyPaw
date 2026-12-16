import { useEffect, useState } from 'react'
import { IPC } from '@shared/ipc'
import type { AllowResult, DistractionEvent } from '@shared/types'
import { useTimer } from '../timer/useTimer'
import './override.css'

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
          Your pup thinks <strong>{open.window.title}</strong> is a distraction.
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
