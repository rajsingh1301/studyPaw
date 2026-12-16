import type { TaskPlan } from '@shared/types'
import { dataPath, readJson, writeJson } from '../storage/jsonFile'

// Cached AI plans, one per task: <userData>/data/plans.json

let cache: Record<string, TaskPlan> | undefined
const file = () => dataPath('plans.json')

function load(): Record<string, TaskPlan> {
  if (!cache) {
    const raw = readJson(file())
    cache = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, TaskPlan>) : {}
  }
  return cache
}

/** What a plan is based on; a plan is stale once this changes. */
export function planBasis(task: { title: string; notes: string }): string {
  return `${task.title}\n${task.notes}`
}

export function getPlan(taskId: string): TaskPlan | undefined {
  return load()[taskId]
}

export function savePlan(plan: TaskPlan): void {
  load()[plan.taskId] = plan
  writeJson(file(), load())
}

export function deletePlan(taskId: string): void {
  if (!load()[taskId]) return
  delete load()[taskId]
  writeJson(file(), load())
}
