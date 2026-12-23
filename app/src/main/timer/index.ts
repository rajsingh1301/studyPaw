import { app, ipcMain, Notification, powerMonitor } from 'electron'
import { randomUUID } from 'node:crypto'
import { IPC } from '@shared/ipc'
import type { Settings } from '@shared/settings'
import type { TimerPhase, TimerState } from '@shared/types'
import { bus } from '../eventBus'
import { getSettings } from '../settings/store'
import { dataPath, readJson, writeJson } from '../storage/jsonFile'
import { TimerEngine, type PhaseChange, type RunningPhase, type TimerDurations } from './engine'

// Pomodoro timer (feature 1). Runs in the main process; emits TimerState on
// the bus ('timer:state', forwarded to IPC timer:state) every second and on
// every phase change.

/** Argument of the timer:start IPC call. */
export interface StartOptions {
  /** Demo mode: 30-second study, 1-minute breaks, a fast pup; earns no XP or streak. */
  testMode?: boolean
}

const MINUTE = 60_000
/** Demo mode (the "test mode" flag): short phases so the whole story fits in a couple of minutes. */
export const DEMO_STUDY_MS = 30_000
const DEMO_BREAK_MS = 60_000

let engine: TimerEngine | null = null
let testMode = false
/** Id of the current (or just finished) study session; breaks keep the id of the study before them. */
let sessionId: string = randomUUID()

function durationsFrom(settings: Settings): TimerDurations {
  const t = settings.timer
  return {
    studyMs: testMode ? DEMO_STUDY_MS : t.studyMinutes * MINUTE,
    breakMs: testMode ? DEMO_BREAK_MS : t.breakMinutes * MINUTE,
    longBreakMs: testMode ? DEMO_BREAK_MS : t.longBreakMinutes * MINUTE,
    sessionsBeforeLongBreak: t.sessionsBeforeLongBreak
  }
}

const NOTIFY: Partial<Record<TimerPhase, { title: string; body: (s: TimerState) => string }>> = {
  study: { title: 'Time to study! 📚', body: (s) => `Session ${s.sessionNumber} has started. Your pup is watching.` },
  break: { title: 'Break time 🐾', body: () => 'Nice work! Stretch, drink some water.' },
  longBreak: { title: 'Long break 🎉', body: () => 'You finished a full cycle. Take a proper rest.' }
}

function notify(change: PhaseChange, state: TimerState): void {
  // Pausing/resuming/stopping are user actions in the app; only announce new phases.
  if (change.from === 'paused' || change.to === 'paused' || change.to === 'idle') return
  const msg = NOTIFY[change.to]
  if (!msg || !Notification.isSupported()) return
  new Notification({ title: msg.title, body: msg.body(state) }).show()
}

function onPhaseChange(change: PhaseChange, state: TimerState): void {
  // A new study phase (not a resume) starts a new session.
  if (change.to === 'study' && change.from !== 'paused') sessionId = randomUUID()
  bus.emit('timer:phaseChanged', { from: change.from, to: change.to, sessionId })
  notify(change, state)
}

function onState(state: TimerState): void {
  bus.emit('timer:state', state)
}

export function getTimerState(): TimerState {
  return engine?.getState() ?? { phase: 'idle', remainingMs: 0, sessionNumber: 1 }
}

/** True during a demo-mode run (it must not count toward XP, streak or the weekly view). */
export function isTestMode(): boolean {
  return testMode
}

/** Id of the current study session (breaks report the session they follow). */
export function getSessionId(): string {
  return sessionId
}

/** Start a new cycle (or resume if paused), with the saved lengths. Used by the tray. */
export function startTimer(): void {
  if (engine?.getState().phase === 'idle') {
    testMode = false
    engine.setDurations(durationsFrom(getSettings()))
  }
  engine?.start()
}

export function pauseTimer(): void {
  engine?.pause()
}

export function resumeTimer(): void {
  engine?.resume()
}

/**
 * Sleep or a locked screen pauses a running phase, so time away is not counted
 * as study (report, XP) and the pup doesn't bark at whatever was open on wake.
 * The user resumes by hand; a notification on wake says so.
 */
let pausedForSleep = false

function pauseForSleep(): void {
  const phase = engine?.getState().phase
  if (!phase || phase === 'idle' || phase === 'paused') return
  engine?.pause()
  pausedForSleep = true
}

function onWake(): void {
  if (!pausedForSleep) return
  pausedForSleep = false
  if (engine?.getState().phase !== 'paused' || !Notification.isSupported()) return
  new Notification({
    title: 'Timer paused while you were away ⏸',
    body: 'Press Resume in StudyPaw when you are ready to keep going.'
  }).show()
}

function watchPower(): void {
  powerMonitor.on('suspend', pauseForSleep)
  powerMonitor.on('lock-screen', pauseForSleep)
  powerMonitor.on('resume', onWake)
  powerMonitor.on('unlock-screen', onWake)
}

// ---------- Surviving a restart ----------
// The running phase is saved on every phase change and every few seconds, so a
// quit or crash mid-session comes back paused instead of losing the session.

interface SavedTimer {
  phase: RunningPhase
  remainingMs: number
  sessionNumber: number
  sessionId: string
  testMode: boolean
  savedAt: number
}

const SAVE_EVERY_MS = 10_000
/** A saved session older than this is stale: start fresh. */
const MAX_RESTORE_AGE_MS = 12 * 60 * MINUTE
const savedFile = () => dataPath('timer-state.json')
let lastSave = 0

function saveTimer(): void {
  lastSave = Date.now()
  const snap = engine?.snapshot()
  const saved: SavedTimer | null = snap ? { ...snap, sessionId, testMode, savedAt: lastSave } : null
  writeJson(savedFile(), saved)
}

/** The session the app was in when it last closed, if any (read once at startup by other modules too). */
export function savedTimer(): SavedTimer | null {
  const raw = readJson(savedFile()) as SavedTimer | null | undefined
  if (!raw || typeof raw !== 'object' || !['study', 'break', 'longBreak'].includes(raw.phase)) return null
  if (Date.now() - raw.savedAt > MAX_RESTORE_AGE_MS) return null
  return raw
}

function restoreTimer(): void {
  const saved = savedTimer()
  if (!saved || !engine) return
  sessionId = saved.sessionId
  testMode = Boolean(saved.testMode)
  engine.setDurations(durationsFrom(getSettings()))
  engine.restore(saved)
  if (Notification.isSupported()) {
    new Notification({
      title: 'Welcome back 🐾',
      body: 'Your session was saved when StudyPaw closed. Press Resume to carry on.'
    }).show()
  }
}

export function initTimer(): void {
  engine = new TimerEngine(durationsFrom(getSettings()), {
    onState: (state) => {
      onState(state)
      if (state.phase !== 'idle' && state.phase !== 'paused' && Date.now() - lastSave >= SAVE_EVERY_MS) saveTimer()
    },
    onPhaseChange: (change, state) => {
      onPhaseChange(change, state)
      saveTimer()
    }
  })

  bus.on('settings:changed', (settings) => engine?.setDurations(durationsFrom(settings)))

  ipcMain.handle(IPC.timer.start, (_e, options?: StartOptions) => {
    if (engine?.getState().phase === 'idle') {
      testMode = Boolean(options?.testMode)
      engine.setDurations(durationsFrom(getSettings()))
    }
    engine?.start()
    return getTimerState()
  })
  ipcMain.handle(IPC.timer.pause, () => (engine?.pause(), getTimerState()))
  ipcMain.handle(IPC.timer.resume, () => (engine?.resume(), getTimerState()))
  ipcMain.handle(IPC.timer.skip, () => (engine?.skip(), getTimerState()))
  ipcMain.handle(IPC.timer.reset, () => {
    engine?.stop()
    // Demo mode only lasts for one run; back to the real lengths when stopped.
    testMode = false
    engine?.setDurations(durationsFrom(getSettings()))
    return getTimerState()
  })

  setInterval(() => engine?.tick(), 1000)
  watchPower()
  app.on('before-quit', saveTimer)
  // After the other modules have subscribed to the bus (they're initialised after the timer).
  setImmediate(restoreTimer)
}
