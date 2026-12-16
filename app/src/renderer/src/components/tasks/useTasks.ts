import { useEffect, useState } from 'react'
import { IPC } from '@shared/ipc'
import type { CurrentTask, Task, TaskPlan } from '@shared/types'

/** Live task list and current task from the main process. */
export function useTasks(): { tasks: Task[] | null; current: CurrentTask } {
  const [tasks, setTasks] = useState<Task[] | null>(null)
  const [current, setCurrent] = useState<CurrentTask>({ taskId: null, chunkId: null })

  useEffect(() => {
    void window.studypaw.invoke<Task[]>(IPC.tasks.list).then(setTasks)
    void window.studypaw.invoke<CurrentTask>(IPC.tasks.getCurrent).then(setCurrent)
    const offs = [
      window.studypaw.on<Task[]>(IPC.tasks.changed, setTasks),
      window.studypaw.on<CurrentTask>(IPC.tasks.currentChanged, setCurrent)
    ]
    return () => offs.forEach((off) => off())
  }, [])

  return { tasks, current }
}

/**
 * Cached plan for a task (never calls the AI). Re-reads whenever `refreshKey`
 * changes, e.g. when a chunk of a just-made plan is picked as the session goal.
 */
export function useCachedPlan(
  taskId: string | null,
  refreshKey: unknown = null
): [TaskPlan | null, (p: TaskPlan | null) => void] {
  const [plan, setPlan] = useState<TaskPlan | null>(null)
  useEffect(() => {
    let alive = true
    if (!taskId) setPlan(null)
    else void window.studypaw.invoke<TaskPlan | null>(IPC.ai.getPlan, taskId).then((p) => alive && setPlan(p))
    return () => {
      alive = false
    }
  }, [taskId, refreshKey])
  return [plan, setPlan]
}

export function setCurrentTask(taskId: string | null, chunkId: string | null = null): void {
  const next: CurrentTask = { taskId, chunkId }
  void window.studypaw.invoke(IPC.tasks.setCurrent, next)
}

/** Strip the "Error invoking remote method '…': Error: " prefix Electron adds. */
export function errorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err)
  return msg.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
}
