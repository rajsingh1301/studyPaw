import type { TimerState } from '@shared/types'

// Placeholder: Pomodoro timer (feature 1). Owned folder: app/src/main/timer

let state: TimerState = { phase: 'idle', remainingMs: 0, sessionNumber: 1 }

export function getTimerState(): TimerState {
  return state
}

export function initTimer(): void {
  state = { phase: 'idle', remainingMs: 0, sessionNumber: 1 }
}
