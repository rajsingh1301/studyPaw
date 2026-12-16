import { useEffect, useState } from 'react'
import { IPC } from '@shared/ipc'
import type { TimerState } from '@shared/types'

/** Live TimerState from the main process. */
export function useTimer(): TimerState | null {
  const [timer, setTimer] = useState<TimerState | null>(null)

  useEffect(() => {
    void window.studypaw.invoke<TimerState>(IPC.timer.get).then(setTimer)
    return window.studypaw.on<TimerState>(IPC.timer.state, setTimer)
  }, [])

  return timer
}

export function formatMs(ms: number): string {
  const total = Math.ceil(ms / 1000)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}
