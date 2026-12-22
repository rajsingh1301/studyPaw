import type { TimerPhase, TimerState } from '@shared/types'

/** A phase the timer actually counts down (paused/idle are not running phases). */
export type RunningPhase = 'study' | 'break' | 'longBreak'

export interface TimerDurations {
  studyMs: number
  breakMs: number
  longBreakMs: number
  sessionsBeforeLongBreak: number
}

export interface PhaseChange {
  from: TimerPhase
  to: TimerPhase
  /** True when the phase ended by itself (countdown hit zero), false for user actions. */
  automatic: boolean
}

export interface EngineCallbacks {
  onState(state: TimerState): void
  onPhaseChange(change: PhaseChange, state: TimerState): void
}

/**
 * Pure Pomodoro state machine. Time comes from `now()` so it can be driven
 * by a fake clock; ticking is done by the caller via `tick()`.
 *
 * idle --start--> study --(ends)--> break | longBreak --(ends)--> study ...
 * any running phase --pause--> paused --resume--> same phase
 * any --stop--> idle
 */
export class TimerEngine {
  private phase: TimerPhase = 'idle'
  /** Phase to return to when resuming from pause. */
  private pausedPhase: RunningPhase | null = null
  private sessionNumber = 1
  private remainingMs = 0
  /** Epoch ms when the running phase ends; null when not running. */
  private endsAt: number | null = null

  constructor(
    private durations: TimerDurations,
    private callbacks: EngineCallbacks,
    private now: () => number = Date.now
  ) {
    this.remainingMs = durations.studyMs
  }

  getState(): TimerState {
    return { phase: this.phase, remainingMs: this.remainingMs, sessionNumber: this.sessionNumber }
  }

  /** Phase currently counting down, or the one that is paused. */
  get activePhase(): RunningPhase | null {
    if (this.phase === 'paused') return this.pausedPhase
    return this.phase === 'idle' ? null : this.phase
  }

  setDurations(durations: TimerDurations): void {
    this.durations = durations
    // While idle, show the new study length straight away.
    if (this.phase === 'idle') {
      this.remainingMs = durations.studyMs
      this.emitState()
    }
  }

  start(): void {
    if (this.phase === 'paused') return this.resume()
    if (this.phase !== 'idle') return
    this.sessionNumber = 1
    this.enter('study', false)
  }

  pause(): void {
    if (this.phase === 'idle' || this.phase === 'paused') return
    this.remainingMs = this.msLeft()
    this.pausedPhase = this.phase
    this.endsAt = null
    this.changePhase('paused', false)
  }

  resume(): void {
    if (this.phase !== 'paused' || !this.pausedPhase) return
    const phase = this.pausedPhase
    this.pausedPhase = null
    this.endsAt = this.now() + this.remainingMs
    this.changePhase(phase, false)
  }

  /** Running phase, time left and cycle position, for saving across restarts. */
  snapshot(): { phase: RunningPhase; remainingMs: number; sessionNumber: number } | null {
    const phase = this.activePhase
    return phase ? { phase, remainingMs: this.msLeft(), sessionNumber: this.sessionNumber } : null
  }

  /** Come back from a restart: the saved phase, paused, with the time it had left. Only while idle. */
  restore(saved: { phase: RunningPhase; remainingMs: number; sessionNumber: number }): void {
    if (this.phase !== 'idle') return
    this.sessionNumber = Math.max(1, saved.sessionNumber)
    this.remainingMs = Math.max(0, saved.remainingMs)
    this.pausedPhase = saved.phase
    this.endsAt = null
    this.changePhase('paused', false)
  }

  /** End the current phase now and move to the next one. */
  skip(): void {
    if (this.phase === 'idle') return
    this.advance(false)
  }

  stop(): void {
    if (this.phase === 'idle') return
    this.pausedPhase = null
    this.endsAt = null
    this.sessionNumber = 1
    this.remainingMs = this.durations.studyMs
    this.changePhase('idle', false)
  }

  /** Call about once a second. Emits state and advances when the phase runs out. */
  tick(): void {
    if (this.endsAt === null) return
    this.remainingMs = this.msLeft()
    if (this.remainingMs <= 0) this.advance(true)
    else this.emitState()
  }

  private advance(automatic: boolean): void {
    const current = this.activePhase
    this.pausedPhase = null
    if (current === 'study') {
      const long = this.sessionNumber % this.durations.sessionsBeforeLongBreak === 0
      this.enter(long ? 'longBreak' : 'break', automatic)
    } else if (current === 'longBreak') {
      this.sessionNumber = 1
      this.enter('study', automatic)
    } else {
      this.sessionNumber += 1
      this.enter('study', automatic)
    }
  }

  private enter(phase: RunningPhase, automatic: boolean): void {
    this.remainingMs = this.durationOf(phase)
    this.endsAt = this.now() + this.remainingMs
    this.changePhase(phase, automatic)
  }

  private changePhase(to: TimerPhase, automatic: boolean): void {
    const from = this.phase
    this.phase = to
    const state = this.getState()
    this.callbacks.onPhaseChange({ from, to, automatic }, state)
    this.callbacks.onState(state)
  }

  private emitState(): void {
    this.callbacks.onState(this.getState())
  }

  private msLeft(): number {
    return this.endsAt === null ? this.remainingMs : Math.max(0, this.endsAt - this.now())
  }

  private durationOf(phase: RunningPhase): number {
    if (phase === 'study') return this.durations.studyMs
    if (phase === 'break') return this.durations.breakMs
    return this.durations.longBreakMs
  }
}
