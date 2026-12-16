import { ipcMain } from 'electron'
import { randomUUID } from 'node:crypto'
import { IPC } from '@shared/ipc'
import type { AiResult, Classification, TaskChunk, TaskPlan, WindowInfo } from '@shared/types'
import { setUnknownClassifier } from '../detection'
import { getSettings } from '../settings/store'
import { getCurrent, getCurrentTask, getTask, setCurrent } from '../tasks'
import { getPlan, planBasis, savePlan } from '../tasks/plans'
import * as client from './client'

// AI features in the app, all through the backend client:
//  - "Plan this task" (cached per task until its title/notes change)
//  - classification of windows the block/allow lists can't decide
//  - quiz/grade helpers for the break quiz

export { quiz, grade } from './client'

// ---------- Planner ----------

async function planTask(taskId: string, options?: { force?: boolean }): Promise<AiResult<TaskPlan>> {
  const task = await getTask(taskId)
  if (!task) return { ok: false, error: { kind: 'server', message: 'That task no longer exists.' } }

  const basis = planBasis(task)
  const cached = getPlan(taskId)
  if (cached && cached.basedOn === basis && !options?.force) return { ok: true, data: cached }

  const studyMinutes = getSettings().timer.studyMinutes
  const result = await client.plan({ taskTitle: task.title, taskNotes: task.notes, studyMinutes })
  if (!result.ok) return result

  const chunks: TaskChunk[] = result.data.chunks.map((c, order) => ({
    id: randomUUID(),
    taskId,
    title: c.title,
    goal: c.goal,
    estimatedSessions: c.estimatedSessions,
    estimateMinutes: c.estimatedSessions * studyMinutes,
    order,
    done: false
  }))
  const plan: TaskPlan = { taskId, chunks, createdAt: Date.now(), studyMinutes, basedOn: basis }
  savePlan(plan)

  // A new plan replaces the chunks: drop a session goal that pointed at the old ones.
  const current = getCurrent()
  if (current.taskId === taskId && current.chunkId) setCurrent({ taskId, chunkId: null })
  return { ok: true, data: plan }
}

// ---------- Window classification ----------

/** After a connection problem, don't ask again until this time (detection polls every second). */
let pausedUntil = 0

async function classifyWindow(win: WindowInfo): Promise<Classification> {
  if (!client.isConfigured() || Date.now() < pausedUntil) return 'unknown'
  const current = await getCurrentTask()
  const result = await client.classify({
    windowTitle: win.title,
    ...(current ? { currentTaskTitle: current.task.title } : {})
  })
  if (result.ok) return result.data.label === 'study' ? 'focus' : 'distraction'

  const backoffSec = result.error.retryAfterSeconds ?? 60
  pausedUntil = Date.now() + backoffSec * 1000
  console.warn(`[ai] classify unavailable (${result.error.kind}); pausing ${backoffSec}s`)
  return 'unknown'
}

export function initAi(): void {
  ipcMain.handle(IPC.ai.planTask, (_e, taskId: string, options?: { force?: boolean }) => planTask(taskId, options))
  ipcMain.handle(IPC.ai.getPlan, (_e, taskId: string) => getPlan(taskId) ?? null)
  setUnknownClassifier(classifyWindow)
}
