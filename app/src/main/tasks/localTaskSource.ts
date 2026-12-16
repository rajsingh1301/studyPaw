import { randomUUID } from 'node:crypto'
import type { TaskSource } from '@shared/taskSource'
import type { NewTask, Task, TaskUpdate } from '@shared/types'
import { dataPath, readJson, writeJson } from '../storage/jsonFile'

/** Tasks stored on this device in <userData>/data/tasks.json. */
export class LocalTaskSource implements TaskSource {
  readonly kind = 'local' as const
  private cache: Task[] | undefined

  constructor(private file = dataPath('tasks.json')) {}

  private load(): Task[] {
    if (!this.cache) {
      const raw = readJson(this.file)
      this.cache = Array.isArray(raw) ? (raw as Task[]) : []
    }
    return this.cache
  }

  private save(): void {
    writeJson(this.file, this.load())
  }

  private find(id: string): Task {
    const task = this.load().find((t) => t.id === id)
    if (!task) throw new Error(`Task not found: ${id}`)
    return task
  }

  async listTasks(): Promise<Task[]> {
    return this.load().map((t) => ({ ...t }))
  }

  async getTask(id: string): Promise<Task | undefined> {
    const task = this.load().find((t) => t.id === id)
    return task && { ...task }
  }

  async markDone(id: string): Promise<Task> {
    return this.updateTask(id, { status: 'done' })
  }

  async createTask(input: NewTask): Promise<Task> {
    const title = input.title.trim()
    if (!title) throw new Error('A task needs a title')
    const task: Task = {
      id: randomUUID(),
      title,
      notes: input.notes?.trim() ?? '',
      status: 'todo',
      ...(input.dueDate ? { dueDate: input.dueDate } : {}),
      source: 'local'
    }
    this.load().push(task)
    this.save()
    return { ...task }
  }

  async updateTask(id: string, update: TaskUpdate): Promise<Task> {
    const task = this.find(id)
    if (update.title !== undefined) {
      const title = update.title.trim()
      if (!title) throw new Error('A task needs a title')
      task.title = title
    }
    if (update.notes !== undefined) task.notes = update.notes.trim()
    if (update.status !== undefined) task.status = update.status
    if (update.dueDate !== undefined) {
      if (update.dueDate) task.dueDate = update.dueDate
      else delete task.dueDate
    }
    this.save()
    return { ...task }
  }

  async deleteTask(id: string): Promise<void> {
    const tasks = this.load()
    const i = tasks.findIndex((t) => t.id === id)
    if (i < 0) throw new Error(`Task not found: ${id}`)
    tasks.splice(i, 1)
    this.save()
  }
}
