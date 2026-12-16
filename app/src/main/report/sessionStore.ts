import type { SessionSummary } from '@shared/types'
import { dataPath, readJson, writeJson } from '../storage/jsonFile'

// Session summaries, one per study session: <userData>/data/sessions.json

let cache: SessionSummary[] | undefined
const file = () => dataPath('sessions.json')

function load(): SessionSummary[] {
  if (!cache) {
    const raw = readJson(file())
    cache = Array.isArray(raw) ? (raw as SessionSummary[]) : []
  }
  return cache
}

export function saveSession(summary: SessionSummary): void {
  const list = load()
  const i = list.findIndex((s) => s.id === summary.id)
  if (i >= 0) list[i] = summary
  else list.push(summary)
  writeJson(file(), list)
}

export function getSession(id: string): SessionSummary | undefined {
  return load().find((s) => s.id === id)
}

/** Newest first. */
export function listSessions(): SessionSummary[] {
  return [...load()].sort((a, b) => b.startedAt - a.startedAt)
}
