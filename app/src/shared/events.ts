import type {
  ClassifiedWindow,
  CurrentTask,
  DistractionEvent,
  PetMood,
  RewardsState,
  SessionSummary,
  Settings,
  Task,
  TimerState,
  WindowInfo
} from './types'

/** Payloads for the main-process event bus (module-to-module, not IPC). */
export interface BusEvents {
  'timer:state': TimerState
  'timer:phaseChanged': { from: TimerState['phase']; to: TimerState['phase']; sessionId: string }
  'detection:window': WindowInfo
  'detection:classified': ClassifiedWindow
  'distraction:started': DistractionEvent
  'distraction:ended': DistractionEvent
  'pet:mood': PetMood
  'pet:override': { window: WindowInfo; sessionId: string }
  'tasks:changed': Task[]
  'tasks:current': CurrentTask
  'session:completed': SessionSummary
  'rewards:changed': RewardsState
  'settings:changed': Settings
}

export type BusEventName = keyof BusEvents
