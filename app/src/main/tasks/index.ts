import { BrowserWindow, ipcMain } from 'electron'
import { IPC } from '@shared/ipc'
import type { TaskSource } from '@shared/taskSource'
import type { CurrentTask, NewTask, Task, TaskChunk, TaskSourceKind, TaskUpdate } from '@shared/types'
import { bus } from '../eventBus'
import { dataPath, readJson, writeJson } from '../storage/jsonFile'
import { LocalTaskSource } from './localTaskSource'
import { deletePlan, getPlan } from './plans'

// Task manager (feature 6). ALL task access goes through TaskSource
// implementations registered here: local tasks, and Notion (main/notion),
// which registers itself with registerTaskSource().

const sources = new Map<TaskSourceKind, TaskSource>()
let current: CurrentTask = { taskId: null, chunkId: null }

export function registerTaskSource(source: TaskSource): void {
  sources.set(source.kind, source)
}

function sourceFor(kind: TaskSourceKind): TaskSource {
  const source = sources.get(kind)
  if (!source) throw new Error(`No task source for "${kind}"`)
  return source
}

/** Find which source owns a task. */
async function locate(id: string): Promise<{ source: TaskSource; task: Task }> {
  for (const source of sources.values()) {
    const task = await source.getTask(id)
    if (task) return { source, task }
  }
  throw new Error('That task no longer exists.')
}

// ---------- Public API for other main-process modules ----------

export async function listTasks(): Promise<Task[]> {
  const all = await Promise.all([...sources.values()].map((s) => s.listTasks()))
  return all.flat()
}

export async function getTask(id: string): Promise<Task | undefined> {
  for (const source of sources.values()) {
    const task = await source.getTask(id)
    if (task) return task
  }
  return undefined
}

export function getCurrent(): CurrentTask {
  return { ...current }
}

/** The current task and its chosen chunk (session goal), if any. */
export async function getCurrentTask(): Promise<{ task: Task; chunk?: TaskChunk } | undefined> {
  if (!current.taskId) return undefined
  const task = await getTask(current.taskId)
  if (!task) return undefined
  const chunk = current.chunkId ? getPlan(task.id)?.chunks.find((c) => c.id === current.chunkId) : undefined
  return { task, chunk }
}

// ---------- Changes ----------

function send(channel: string, payload: unknown): void {
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send(channel, payload)
}

async function broadcastTasks(): Promise<void> {
  const tasks = await listTasks()
  bus.emit('tasks:changed', tasks)
  send(IPC.tasks.changed, tasks)
}

/** Re-read every source and tell everyone (e.g. after a Notion sync). */
export const refreshTasks = broadcastTasks

const CURRENT_FILE = () => dataPath('current-task.json')

export function setCurrent(next: CurrentTask): CurrentTask {
  current = { taskId: next.taskId ?? null, chunkId: next.taskId ? (next.chunkId ?? null) : null }
  writeJson(CURRENT_FILE(), current)
  bus.emit('tasks:current', getCurrent())
  send(IPC.tasks.currentChanged, getCurrent())
  return getCurrent()
}

async function create(input: NewTask): Promise<Task> {
  const source = sourceFor('local')
  if (!source.createTask) throw new Error('Cannot create tasks here.')
  const task = await source.createTask(input)
  await broadcastTasks()
  return task
}

async function update(id: string, change: TaskUpdate): Promise<Task> {
  const { source } = await locate(id)
  if (!source.updateTask) throw new Error(`Tasks from ${source.kind} can't be edited here.`)
  const task = await source.updateTask(id, change)
  await broadcastTasks()
  return task
}

async function remove(id: string): Promise<void> {
  const { source } = await locate(id)
  if (!source.deleteTask) throw new Error(`Tasks from ${source.kind} can't be deleted here.`)
  await source.deleteTask(id)
  deletePlan(id)
  if (current.taskId === id) setCurrent({ taskId: null, chunkId: null })
  await broadcastTasks()
}

async function markDone(id: string): Promise<Task> {
  const { source } = await locate(id)
  const task = await source.markDone(id)
  await broadcastTasks()
  return task
}

export function initTasks(): void {
  registerTaskSource(new LocalTaskSource())

  const saved = readJson(CURRENT_FILE()) as CurrentTask | undefined
  if (saved && typeof saved === 'object') current = { taskId: saved.taskId ?? null, chunkId: saved.chunkId ?? null }

  ipcMain.handle(IPC.tasks.list, () => listTasks())
  ipcMain.handle(IPC.tasks.get, (_e, id: string) => getTask(id))
  ipcMain.handle(IPC.tasks.create, (_e, input: NewTask) => create(input))
  ipcMain.handle(IPC.tasks.update, (_e, id: string, change: TaskUpdate) => update(id, change))
  ipcMain.handle(IPC.tasks.delete, (_e, id: string) => remove(id))
  ipcMain.handle(IPC.tasks.markDone, (_e, id: string) => markDone(id))
  ipcMain.handle(IPC.tasks.getCurrent, () => getCurrent())
  ipcMain.handle(IPC.tasks.setCurrent, (_e, next: CurrentTask) => setCurrent(next))
}
