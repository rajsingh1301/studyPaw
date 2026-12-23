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

/** A task as the agenda endpoint takes it. */
function toInput(t: Task) {
  return {
    id: t.id,
    title: t.title.slice(0, 200),
    notes: t.notes.slice(0, 1500),
    ...(t.dueDate ? { dueDate: t.dueDate } : {}),
    status: t.status === 'inProgress' ? ('inProgress' as const) : ('todo' as const),
    ...(t.listName ? { list: t.listName.slice(0, 120) } : {})
  }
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
      tasks: tasks.map(toInput)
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

// ---------- Guides for tasks outside today's plan ----------
// The plan covers the tasks picked for today. A task the student picks by hand
// gets its own guide (where to stay, what to avoid), worked out from its title
// and notes, so the pup knows where they should be whatever they study.

const guidesFile = () => dataPath('focus-guides.json')
type StoredGuide = FocusGuide & { basis: string; at: number }
const MAX_STORED_GUIDES = 100
let guides: Record<string, StoredGuide> = {}
const guiding = new Map<string, Promise<void>>()

const basisOf = (t: Task) => `${t.title}\n${t.notes}`.slice(0, 1800)

function loadGuides(): Record<string, StoredGuide> {
  const raw = readJson(guidesFile()) as Record<string, StoredGuide> | undefined
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
}

/** Work out where to stay for one task (once per task text), unless today's plan has it. */
function ensureGuide(task: Task): Promise<void> {
  if (agenda?.items.some((i) => i.taskId === task.id) || !client.isConfigured()) return Promise.resolve()
  if (guides[task.id]?.basis === basisOf(task)) return Promise.resolve()
  const running = guiding.get(task.id)
  if (running) return running
  const job = (async () => {
    const { studyMinutes } = getSettings().timer
    const res = await client.agenda({ today: localDate(Date.now()), studyMinutes, sessions: 1, tasks: [toInput(task)] })
    const item = res.ok ? res.data.items.find((i) => i.taskId === task.id) : undefined
    if (!item) {
      if (!res.ok) console.warn('[agenda] no focus guide for a task:', res.error.message)
      return
    }
    guides[task.id] = { stayOn: item.stayOn, avoid: item.avoid, basis: basisOf(task), at: Date.now() }
    // Keep the newest ones.
    const kept = Object.entries(guides).sort((a, b) => b[1].at - a[1].at).slice(0, MAX_STORED_GUIDES)
    guides = Object.fromEntries(kept)
    writeJson(guidesFile(), guides)
  })()
    .catch((err) => console.warn('[agenda] focus guide failed:', err))
    .finally(() => guiding.delete(task.id))
  guiding.set(task.id, job)
  return job
}

/** The focus guide for a task: from today's plan, else its own guide. */
export function focusFor(taskId: string | null | undefined): (FocusGuide & { sessions: number }) | null {
  if (!taskId) return null
  const item = agenda?.items.find((i) => i.taskId === taskId)
  if (item) return { stayOn: item.stayOn, avoid: item.avoid, sessions: item.sessions }
  const own = guides[taskId]
  return own ? { stayOn: own.stayOn, avoid: own.avoid, sessions: 1 } : null
}

/** Point detection at the current task's guide, working one out first if it has none. */
async function applyCurrentFocus(): Promise<void> {
  const current = await getCurrentTask()
  setTaskFocus(focusFor(current?.task.id))
  if (!current) return
  await ensureGuide(current.task)
  // Still the same task once the guide is in?
  const now = await getCurrentTask()
  if (now?.task.id === current.task.id) setTaskFocus(focusFor(current.task.id))
}

/** Wait for the current task's guide, but not so long that the session start feels slow. */
const GUIDE_WAIT_MS = 8000
const settle = (p: Promise<void>) => Promise.race([p, new Promise<void>((r) => setTimeout(r, GUIDE_WAIT_MS))])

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
  guides = loadGuides()
  void applyCurrentFocus()

  let lastTaskId = getCurrent().taskId
  bus.on('tasks:current', ({ taskId }) => {
    // A new part of the same task keeps the verdicts; a different task does not.
    if (taskId !== lastTaskId) forgetAiVerdicts()
    lastTaskId = taskId
    void applyCurrentFocus()
  })
  bus.on('timer:phaseChanged', ({ from, to }) => {
    if (to === 'study' && from !== 'paused') void settle(applyCurrentFocus()).then(announceSession)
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
