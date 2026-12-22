import type { QuizResult, WeakTopic } from '@shared/types'
import { dataPath, readJson, writeJson } from '../storage/jsonFile'

// Quiz results and weak topics, stored locally:
//   <userData>/data/quiz-results.json, <userData>/data/weak-topics.json

let results: QuizResult[] | undefined
let weak: WeakTopic[] | undefined

function loadResults(): QuizResult[] {
  if (!results) {
    const raw = readJson(dataPath('quiz-results.json'))
    results = Array.isArray(raw) ? (raw as QuizResult[]) : []
  }
  return results
}

function loadWeak(): WeakTopic[] {
  if (!weak) {
    const raw = readJson(dataPath('weak-topics.json'))
    weak = Array.isArray(raw) ? (raw as WeakTopic[]) : []
  }
  return weak
}

export function saveResult(result: QuizResult): void {
  loadResults().push(result)
  writeJson(dataPath('quiz-results.json'), loadResults())
}

export function listResults(filter?: { sessionId?: string; since?: number }): QuizResult[] {
  return loadResults().filter(
    (r) => (!filter?.sessionId || r.sessionId === filter.sessionId) && (!filter?.since || r.answeredAt >= filter.since)
  )
}

/** Count `weight` misses for a topic (case-insensitive match on the name). */
export function addWeakTopic(topic: string, at = Date.now(), weight = 1): void {
  const name = topic.trim()
  if (!name) return
  const list = loadWeak()
  const existing = list.find((w) => w.topic.toLowerCase() === name.toLowerCase())
  if (existing) {
    existing.misses += weight
    existing.lastMissedAt = at
  } else {
    list.push({ topic: name, misses: weight, lastMissedAt: at })
  }
  writeJson(dataPath('weak-topics.json'), list)
}

/**
 * A correct answer on a weak topic: one miss fewer, and the topic is dropped
 * once it reaches zero, so the list shows what still needs review.
 */
export function resolveWeakTopic(topic: string): void {
  const name = topic.trim().toLowerCase()
  const list = loadWeak()
  const i = list.findIndex((w) => w.topic.toLowerCase() === name)
  if (i < 0) return
  list[i]!.misses -= 1
  if (list[i]!.misses <= 0) list.splice(i, 1)
  writeJson(dataPath('weak-topics.json'), list)
}

/** Most-missed first, then most recent. */
export function listWeakTopics(): WeakTopic[] {
  return [...loadWeak()].sort((a, b) => b.misses - a.misses || b.lastMissedAt - a.lastMissedAt)
}
