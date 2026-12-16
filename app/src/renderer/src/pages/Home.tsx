import { useEffect, useState } from 'react'
import { IPC } from '@shared/ipc'
import type { TimerState } from '@shared/types'

export function Home() {
  const [timer, setTimer] = useState<TimerState | null>(null)

  useEffect(() => {
    void window.studypaw.invoke<TimerState>(IPC.timer.get).then(setTimer)
    return window.studypaw.on<TimerState>(IPC.timer.state, setTimer)
  }, [])

  return (
    <section>
      <h2>Home</h2>
      <p>Timer phase: {timer ? timer.phase : '…'}</p>
      <p className="muted">The Pomodoro timer will live here.</p>
    </section>
  )
}
