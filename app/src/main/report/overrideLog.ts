import type { OverrideEvent } from '@shared/types'
import { dataPath, readJson, writeJson } from '../storage/jsonFile'

// Local log of every "This is for study" press: <userData>/data/overrides.json

const FILE = 'overrides.json'
let cache: OverrideEvent[] | undefined

function load(): OverrideEvent[] {
  if (!cache) {
    const raw = readJson(dataPath(FILE))
    cache = Array.isArray(raw) ? (raw as OverrideEvent[]) : []
  }
  return cache
}

export function saveOverride(event: OverrideEvent): void {
  load().push(event)
  writeJson(dataPath(FILE), load())
}

export function listOverrides(filter?: { sessionId?: string; since?: number }): OverrideEvent[] {
  return load().filter(
    (e) => (!filter?.sessionId || e.sessionId === filter.sessionId) && (!filter?.since || e.at >= filter.since)
  )
}
