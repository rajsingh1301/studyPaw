import { BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc'
import type { DistractionEvent, PetMood } from '@shared/types'
import { bus } from '../eventBus'
import { saveDistraction } from '../report/distractionLog'
import { getSettings } from '../settings/store'
import { EscalationEngine } from './engine'

// Wires the escalation state machine to the timer, detection and the pet.
//   in:  timer:phaseChanged, detection:classified, settings:changed (bus)
//   out: pet:mood, distraction:started/ended (bus), distraction:event (IPC), distraction log

let engine: EscalationEngine | null = null

function sendDistraction(event: DistractionEvent): void {
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send(IPC.distraction.event, event)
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

  bus.on('timer:phaseChanged', ({ from, to, sessionId }) => engine?.setPhase(to, sessionId, from))
  bus.on('detection:classified', (cw) => engine?.onClassified(cw))
  bus.on('settings:changed', (s) => engine?.setConfig(s.escalation))

  setInterval(() => engine?.tick(), 500)
}
