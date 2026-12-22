import type {
  ClassifiedWindow,
  CurrentTask,
  DistractionEvent,
  OverrideEvent,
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
  'pet:override': OverrideEvent
  'tasks:changed': Task[]
  'tasks:current': CurrentTask
  /** A plan chunk was ticked off (done: true) or un-ticked. */
  'tasks:chunkDone': { taskId: string; chunkId: string; title: string; done: boolean }
  'session:completed': SessionSummary
  'rewards:changed': RewardsState
  /** XP awarded for a study session (focused minutes, full-session bonus, quiz answers). */
  'rewards:sessionXp': { sessionId: string; xp: number }
  'settings:changed': Settings
}

export type BusEventName = keyof BusEvents
