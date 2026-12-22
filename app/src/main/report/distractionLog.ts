import type { DistractionEvent } from '@shared/types'
import { dataPath, readJson, writeJson } from '../storage/jsonFile'

// Local log of every DistractionEvent (start, end, window, peak mood).
// Stored in <userData>/data/distractions.json; never leaves the device.

const FILE = 'distractions.json'
let cache: DistractionEvent[] | undefined

function load(): DistractionEvent[] {
  if (!cache) {
    const raw = readJson(dataPath(FILE))
    cache = Array.isArray(raw) ? (raw as DistractionEvent[]) : []
  }
  return cache
}

/** Insert a new event or update it by id (an event is saved on start and again on end). */
export function saveDistraction(event: DistractionEvent): void {
  const events = load()
  const i = events.findIndex((e) => e.id === event.id)
  if (i >= 0) events[i] = event
  else events.push(event)
  writeJson(dataPath(FILE), events)
}

/** Distractions left open by a quit or crash end when the app last saved (not when it restarts). */
export function closeOpenDistractions(sessionId: string, at: number): void {
  const open = load().filter((e) => e.sessionId === sessionId && e.endedAt === undefined)
  for (const e of open) saveDistraction({ ...e, endedAt: Math.max(e.startedAt, at) })
}

export function listDistractions(filter?: { sessionId?: string; since?: number }): DistractionEvent[] {
  return load().filter(
    (e) =>
      (!filter?.sessionId || e.sessionId === filter.sessionId) && (!filter?.since || e.startedAt >= filter.since)
  )
}
