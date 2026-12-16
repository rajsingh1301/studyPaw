import type { NewTask, Task, TaskSourceKind, TaskUpdate } from './types'

/**
 * A provider of tasks. The local JSON store implements everything;
 * read-mostly sources (e.g. Notion, later) implement the required members
 * and may leave the local-only CRUD methods undefined.
 */
export interface TaskSource {
  readonly kind: TaskSourceKind

  listTasks(): Promise<Task[]>
  getTask(id: string): Promise<Task | undefined>
  markDone(id: string): Promise<Task>

  /** Local tasks only. */
  createTask?(input: NewTask): Promise<Task>
  updateTask?(id: string, update: TaskUpdate): Promise<Task>
  deleteTask?(id: string): Promise<void>
}
