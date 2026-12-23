import { useEffect, useState } from 'react'
import { IPC } from '@shared/ipc'
import type { TimerPhase } from '@shared/types'
import { formatMs, useTimer } from './useTimer'
import './timer.css'

const TEST_MODE_KEY = 'studypaw.timer.testMode'

const PHASE_LABEL: Record<TimerPhase, string> = {
  idle: 'Ready to study',
  study: 'Studying',
  break: 'Short break',
  longBreak: 'Long break',
  paused: 'Paused'
}

export function TimerPanel() {
  const timer = useTimer()
  const [testMode, setTestMode] = useState(() => localStorage.getItem(TEST_MODE_KEY) === '1')

  useEffect(() => localStorage.setItem(TEST_MODE_KEY, testMode ? '1' : '0'), [testMode])

  if (!timer) return <div className="timer-panel">Loading…</div>

  const { phase } = timer
  const idle = phase === 'idle'
  // Demo mode applies when the timer starts; while idle, preview its 30-second study.
  const shownMs = idle && testMode ? 30_000 : timer.remainingMs
  const call = (channel: Parameters<typeof window.studypaw.invoke>[0], arg?: unknown) =>
    void window.studypaw.invoke(channel, arg)

  return (
    <div className={`timer-panel phase-${phase}`}>
      <div className="timer-phase">
        <span className="hl">{PHASE_LABEL[phase]}</span>
      </div>
      <div className="timer-countdown" aria-live="polite">
        {formatMs(shownMs)}
      </div>
      <div className="timer-session">Session {timer.sessionNumber}</div>

      <div className="timer-controls">
        {idle && (
          <button className="btn primary" onClick={() => call(IPC.timer.start, { testMode })}>
            Start
          </button>
        )}
        {phase === 'paused' && (
          <button className="btn primary" onClick={() => call(IPC.timer.resume)}>
            Resume
          </button>
        )}
        {!idle && phase !== 'paused' && (
          <button className="btn primary" onClick={() => call(IPC.timer.pause)}>
            Pause
          </button>
        )}
        <button className="btn" disabled={idle} onClick={() => call(IPC.timer.skip)}>
          Skip
        </button>
        <button className="btn" disabled={idle} onClick={() => call(IPC.timer.reset)}>
          Stop
        </button>
      </div>

      <label className="timer-testmode" title={idle ? '' : 'Takes effect next time you start'}>
        <input
          type="checkbox"
          checked={testMode}
          disabled={!idle}
          onChange={(e) => setTestMode(e.target.checked)}
        />
        Demo mode (30-second study, fast pup, no XP)
      </label>
    </div>
  )
}
