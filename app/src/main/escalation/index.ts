import { BrowserWindow, ipcMain } from 'electron'
import { randomUUID } from 'node:crypto'
import { IPC } from '@shared/ipc'
import type { AllowResult, DistractionEvent, OverrideEvent, PetMood } from '@shared/types'
import { allowForSession, getLastExternalWindow } from '../detection'
import { bus } from '../eventBus'
import { saveDistraction } from '../report/distractionLog'
import { saveOverride } from '../report/overrideLog'
import { getSettings } from '../settings/store'
import type { Settings } from '@shared/settings'
import { getSessionId, getTimerState, isTestMode } from '../timer'
import { EscalationEngine } from './engine'

// Wires the escalation state machine to the timer, detection and the pet.
//   in:  timer:phaseChanged, detection:classified, settings:changed (bus)
//   out: pet:mood, distraction:started/ended (bus), distraction:event (IPC), distraction log

let engine: EscalationEngine | null = null

/** Demo mode: the whole escalation in 8 seconds, so it fits a 30-second session on stage. */
const DEMO_ESCALATION: Settings['escalation'] = {
  suspiciousAfterSec: 2,
  frowningAfterSec: 4,
  growlingAfterSec: 6,
  barkingAfterSec: 8,
  barkRepeatSec: 5,
  calmStepSec: 1,
  focusWagMinutes: 0
}
const escalationConfig = () => (isTestMode() ? DEMO_ESCALATION : getSettings().escalation)

function send(channel: string, payload: unknown): void {
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send(channel, payload)
}
const sendDistraction = (event: DistractionEvent) => send(IPC.distraction.event, event)

/**
 * "This is for study" (Home button and tray menu): allow the last window
 * outside StudyPaw for the rest of this session, calm the pet instantly and
 * log the override.
 */
export function allowCurrentForStudy(): AllowResult {
  if (getTimerState().phase !== 'study') {
    return { ok: false, reason: 'notStudying', message: 'This only works while a study session is running.' }
  }
  const win = getLastExternalWindow()
  if (!win || !win.title) {
    return { ok: false, reason: 'noWindow', message: "There's no other window to allow yet." }
  }
  allowForSession(win.title)
  const distractionId = engine?.forgive()
  const event: OverrideEvent = {
    id: randomUUID(),
    sessionId: getSessionId(),
    window: win,
    at: Date.now(),
    ...(distractionId ? { distractionId } : {})
  }
  saveOverride(event)
  bus.emit('pet:override', event)
  send(IPC.pet.override, event)
  return { ok: true, title: win.title }
}

/** Make the pet happy for a while (used by rewards when a session starts on a streak). */
export function cheerPet(ms: number): void {
  engine?.cheer(ms)
}

export function getPetMood(): PetMood {
  return engine?.getMood() ?? 'idle'
}

export function initEscalation(): void {
  engine = new EscalationEngine(getSettings().escalation, {
    mood: (mood) => bus.emit('pet:mood', mood),
    distractionStarted: (event) => {
      saveDistraction(event)
      bus.emit('distraction:started', event)
      sendDistraction(event)
    },
    distractionEnded: (event) => {
      saveDistraction(event)
      bus.emit('distraction:ended', event)
      sendDistraction(event)
    }
  })

  bus.on('timer:phaseChanged', ({ from, to, sessionId }) => {
    // A new run may switch between demo and normal timings.
    if (to === 'study' && from !== 'paused') engine?.setConfig(escalationConfig())
    engine?.setPhase(to, sessionId, from)
  })
  bus.on('detection:classified', (cw) => engine?.onClassified(cw))
  bus.on('settings:changed', () => engine?.setConfig(escalationConfig()))

  ipcMain.handle(IPC.pet.allowCurrent, () => allowCurrentForStudy())

  setInterval(() => engine?.tick(), 500)
}
