import type { TaskSource } from '@shared/taskSource'
import type { Task } from '@shared/types'

// Placeholder: local task manager (feature 6). Owned folder: app/src/main/tasks

export const localTaskSource: TaskSource = {
  kind: 'local',
  async listTasks(): Promise<Task[]> {
    return []
  },
  async getTask(): Promise<Task | undefined> {
    return undefined
  },
  async markDone(id: string): Promise<Task> {
    throw new Error(`Task ${id} not found`)
  }
}

export function initTasks(): void {
  // TODO: load tasks from local JSON and register IPC handlers
}
