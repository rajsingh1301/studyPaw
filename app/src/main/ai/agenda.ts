import { BrowserWindow, ipcMain } from 'electron'
import { IPC } from '@shared/ipc'
import type { Agenda, AgendaItem, AiResult, FocusGuide, Task } from '@shared/types'
import { forgetAiVerdicts, setTaskFocus } from '../detection'
import { bus } from '../eventBus'
import { getSettings } from '../settings/store'
import { dataPath, readJson, writeJson } from '../storage/jsonFile'
import { getCurrent, getCurrentTask, listTasks } from '../tasks'
import { localDate } from '../util/date'
import * as client from './client'

// "Plan my day": the AI looks at every open task (local and Notion), picks and
// orders today's, and says for each where on screen to stay and what to avoid.
//   - the pup says the plan for the current task when a study session starts
//   - detection treats "stay on" as focus and "avoid" as distraction for it
// Made on request, after Notion is first connected, and once a day on its own.

const MAX_TASKS = 40
const file = () => dataPath('agenda.json')
let agenda: Agenda | null = null
let making: Promise<AiResult<Agenda>> | null = null

function load(): Agenda | null {
  const raw = readJson(file()) as Agenda | undefined
  return raw && typeof raw === 'object' && Array.isArray(raw.items) ? raw : null
}

export function getAgenda(): Agenda | null {
  return agenda
}

function send(channel: string, payload: unknown): void {
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send(channel, payload)
}

/** Open tasks to plan from: due soonest first, then in progress, then the rest. */
function candidates(tasks: Task[]): Task[] {
  const rank = (t: Task) => (t.status === 'inProgress' ? 0 : 1)
  return tasks
    .filter((t) => t.status !== 'done')
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || rank(a) - rank(b))
    .slice(0, MAX_TASKS)
}

/** Ask the AI for today's plan (one request at a time). */
export function makeAgenda(): Promise<AiResult<Agenda>> {
  making ??= (async (): Promise<AiResult<Agenda>> => {
    const tasks = candidates(await listTasks())
    if (!tasks.length) {
      return { ok: false, error: { kind: 'badResponse', message: 'Add a task (or connect Notion) first, then your pup can plan your day.' } }
    }
    const { studyMinutes, sessionsBeforeLongBreak } = getSettings().timer
    const res = await client.agenda({
      today: localDate(Date.now()),
      studyMinutes,
      sessions: sessionsBeforeLongBreak,
      tasks: tasks.map((t) => ({
        id: t.id,
        title: t.title.slice(0, 200),
        notes: t.notes.slice(0, 1500),
        ...(t.dueDate ? { dueDate: t.dueDate } : {}),
        status: t.status === 'inProgress' ? ('inProgress' as const) : ('todo' as const),
        ...(t.listName ? { list: t.listName.slice(0, 120) } : {})
      }))
    })
    if (!res.ok) return res

    const byId = new Map(tasks.map((t) => [t.id, t]))
    const seen = new Set<string>()
    const items: AgendaItem[] = []
    for (const item of res.data.items) {
      const task = byId.get(item.taskId)
      // Drop made-up or repeated ids.
      if (!task || seen.has(task.id)) continue
      seen.add(task.id)
      items.push({ ...item, title: task.title })
    }
    if (!items.length) return { ok: false, error: { kind: 'badResponse', message: 'The plan came back empty. Please try again.' } }

    agenda = { date: localDate(Date.now()), createdAt: Date.now(), message: res.data.message, items }
    writeJson(file(), agenda)
    send(IPC.ai.agendaChanged, agenda)
    void applyCurrentFocus()
    return { ok: true, data: agenda }
  })().finally(() => (making = null))
  return making
}

/** Today's plan, made now if there isn't one for today yet (and there's something to plan). */
export async function ensureTodaysAgenda(): Promise<void> {
  if (agenda?.date === localDate(Date.now()) || !client.isConfigured()) return
  if (!candidates(await listTasks()).length) return
  const res = await makeAgenda()
  if (!res.ok) console.warn('[agenda] could not plan the day:', res.error.message)
}

/** The focus guide for a task, if today's plan has one. */
export function focusFor(taskId: string | null | undefined): (FocusGuide & { title: string; sessions: number }) | null {
  if (!taskId || !agenda) return null
  const item = agenda.items.find((i) => i.taskId === taskId)
  return item ? { stayOn: item.stayOn, avoid: item.avoid, title: item.title, sessions: item.sessions } : null
}

async function applyCurrentFocus(): Promise<void> {
  const current = await getCurrentTask()
  setTaskFocus(focusFor(current?.task.id))
}

const list = (xs: string[]) => xs.slice(0, 3).join(', ')

/** What the pup says when a study session starts. */
async function announceSession(): Promise<void> {
  const current = await getCurrentTask()
  if (!current) return
  const guide = focusFor(current.task.id)
  const goal = current.chunk ? `\n🎯 ${current.chunk.title}` : ''
  if (guide && (guide.stayOn.length || guide.avoid.length)) {
    const stay = guide.stayOn.length ? `\n✅ Stay on: ${list(guide.stayOn)}` : ''
    const avoid = guide.avoid.length ? `\n🚫 Avoid: ${list(guide.avoid)}` : ''
    bus.emit('pet:say', { text: `Let's do “${current.task.title}”!${goal}${stay}${avoid}`, ms: 9000 })
  } else {
    bus.emit('pet:say', { text: `Let's do “${current.task.title}”!${goal}`, ms: 5000 })
  }
}

/** When the pup starts barking, remind where to go back to. */
async function remindWhereToBe(): Promise<void> {
  const current = await getCurrentTask()
  const guide = focusFor(current?.task.id)
  if (!current || !guide?.stayOn.length) return
  bus.emit('pet:say', { text: `Hey! Back to ${list(guide.stayOn)} for “${current.task.title}”. 🐾`, ms: 6000 })
}

export function initAgenda(): void {
  agenda = load()
  void applyCurrentFocus()

  let lastTaskId = getCurrent().taskId
  bus.on('tasks:current', ({ taskId }) => {
    // A new part of the same task keeps the verdicts; a different task does not.
    if (taskId !== lastTaskId) forgetAiVerdicts()
    lastTaskId = taskId
    void applyCurrentFocus()
  })
  bus.on('timer:phaseChanged', ({ from, to }) => {
    if (to === 'study' && from !== 'paused') void applyCurrentFocus().then(announceSession)
  })
  let lastMood = ''
  bus.on('pet:mood', (mood) => {
    if (mood === 'barking' && lastMood !== 'barking') void remindWhereToBe()
    lastMood = mood
  })

  ipcMain.handle(IPC.ai.agenda, () => agenda)
  ipcMain.handle(IPC.ai.makeAgenda, () => makeAgenda())

  // Once a day on its own: a little after launch (Notion may still be syncing), then hourly for a new day.
  setTimeout(() => void ensureTodaysAgenda(), 15_000)
  setInterval(() => void ensureTodaysAgenda(), 60 * 60_000)
}
