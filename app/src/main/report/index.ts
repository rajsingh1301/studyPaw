import { app, BrowserWindow, clipboard, ClipboardItem, dialog, ipcMain } from 'electron'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { IPC } from '@shared/ipc'
import type { SessionReport, SessionSummary, TaskStatus, TimerPhase } from '@shared/types'
import { bus } from '../eventBus'
import { listResults, listWeakTopics } from '../quiz/store'
import { getRewards } from '../rewards'
import { getCurrentTask, listTasks } from '../tasks'
import { dataPath, readJson, writeJson } from '../storage/jsonFile'
import { isTestMode, savedTimer } from '../timer'
import { counted, distractedMs, focusScore, learning, quizScore, topSites, weekly } from './compute'
import { closeOpenDistractions, listDistractions } from './distractionLog'
import { listOverrides } from './overrideLog'
import { getSession, listSessions, saveSession } from './sessionStore'

// Session reports (feature 9). Builds a SessionSummary when each study phase
// ends, adds the quiz from the break that follows, and serves the Report page.

/** Sessions shorter than this (e.g. an accidental start) aren't recorded. */
const MIN_SESSION_MS = 10_000

interface ActiveSession {
  id: string
  startedAt: number
  studyMs: number
  /** When the current un-paused stretch began; null while paused. */
  runningSince: number | null
  taskTitle?: string
  goalTitle?: string
  completed: Map<string, string>
  /** Plan chunks ticked off, by chunk id. */
  chunks: Map<string, string>
  test: boolean
}

let active: ActiveSession | null = null
/** Session whose break is running now (tasks done and quiz answers go to it). */
let inBreakFor: string | null = null
let taskStatus = new Map<string, TaskStatus>()
/** XP awarded before the session's summary was saved (the two run in the same tick). */
const pendingXp = new Map<string, number>()

const STUDY_ENDS: TimerPhase[] = ['break', 'longBreak', 'idle']

// ---------- Surviving a restart ----------
// The session in progress is saved so a quit or crash doesn't lose its study
// time; the timer restores the phase (paused) and this picks the session back up.

interface SavedSession extends Omit<ActiveSession, 'completed' | 'chunks' | 'runningSince'> {
  completed: [string, string][]
  chunks: [string, string][]
}
const activeFile = () => dataPath('report-active.json')
const PERSIST_EVERY_MS = 10_000
let lastPersist = 0

function persist(): void {
  const now = Date.now()
  lastPersist = now
  let saved: SavedSession | null = null
  if (active) {
    const { runningSince, completed, chunks, ...rest } = active
    // Count the running stretch up to now; it comes back paused.
    saved = { ...rest, studyMs: rest.studyMs + (runningSince != null ? now - runningSince : 0), completed: [...completed], chunks: [...chunks] }
  }
  writeJson(activeFile(), { session: saved, inBreakFor })
}

function restore(): void {
  const timer = savedTimer()
  const raw = readJson(activeFile()) as { session?: SavedSession | null; inBreakFor?: string | null } | undefined
  if (!timer || !raw) return
  if (timer.phase === 'study' && raw.session?.id === timer.sessionId) {
    closeOpenDistractions(timer.sessionId, timer.savedAt)
    active = { ...raw.session, runningSince: null, completed: new Map(raw.session.completed), chunks: new Map(raw.session.chunks) }
  } else if (timer.phase !== 'study' && raw.inBreakFor === timer.sessionId) {
    inBreakFor = timer.sessionId
  }
}

function send(channel: string, payload: unknown): void {
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send(channel, payload)
}

function startSession(id: string): void {
  const now = Date.now()
  const session: ActiveSession = { id, startedAt: now, studyMs: 0, runningSince: now, completed: new Map(), chunks: new Map(), test: isTestMode() }
  active = session
  void getCurrentTask().then((current) => {
    if (!current) return
    session.taskTitle = current.task.title
    if (current.chunk) session.goalTitle = current.chunk.title
    persist()
  })
}

function pauseSession(now: number): void {
  if (active?.runningSince != null) {
    active.studyMs += now - active.runningSince
    active.runningSince = null
  }
}

/** Build and save the summary. Runs after other listeners so open distractions are closed first. */
function finishSession(endedAt: number): void {
  const session = active
  if (!session) return
  pauseSession(endedAt)
  active = null
  if (session.studyMs < MIN_SESSION_MS) return

  setTimeout(() => {
    const distractions = listDistractions({ sessionId: session.id })
    const distracted = distractedMs(distractions, session.startedAt, endedAt)
    const summary: SessionSummary = {
      id: session.id,
      startedAt: session.startedAt,
      endedAt,
      studyMs: session.studyMs,
      distractedMs: distracted,
      focusScore: focusScore(session.studyMs, distracted, counted(distractions).length),
      distractions,
      overrides: listOverrides({ sessionId: session.id }).length,
      tasksCompleted: [...session.completed.keys()],
      completedTaskTitles: [...session.completed.values()],
      completedChunkTitles: [...session.chunks.values()],
      ...(session.taskTitle ? { taskTitle: session.taskTitle } : {}),
      ...(session.goalTitle ? { goalTitle: session.goalTitle } : {}),
      quizResults: listResults({ sessionId: session.id }),
      // XP comes from the rewards module ('rewards:sessionXp'); it may already have arrived.
      xpEarned: pendingXp.get(session.id) ?? 0,
      ...(session.test ? { test: true } : {})
    }
    pendingXp.delete(session.id)
    saveSession(summary)
    bus.emit('session:completed', summary)
    send(IPC.report.changed, summary)
  }, 0)
}

/** Re-read the quiz answers (and anything else logged late) for a saved session. */
function refresh(id: string, extra?: Partial<SessionSummary>): SessionSummary | undefined {
  const saved = getSession(id)
  if (!saved) return undefined
  const updated: SessionSummary = { ...saved, quizResults: listResults({ sessionId: id }), ...extra }
  saveSession(updated)
  send(IPC.report.changed, updated)
  return updated
}

/** A task was just marked done: credit it to the running session or the one whose break this is. */
function creditTask(id: string, title: string): void {
  if (active) {
    active.completed.set(id, title)
    persist()
  }
  else if (inBreakFor) {
    const saved = getSession(inBreakFor)
    if (saved && !saved.tasksCompleted.includes(id)) {
      refresh(inBreakFor, {
        tasksCompleted: [...saved.tasksCompleted, id],
        completedTaskTitles: [...saved.completedTaskTitles, title]
      })
    }
  }
}

/** A plan chunk was ticked (or un-ticked): credit it like a finished task. */
function creditChunk(chunkId: string, title: string, done: boolean): void {
  if (active) {
    if (done) active.chunks.set(chunkId, title)
    else active.chunks.delete(chunkId)
    persist()
  } else if (inBreakFor && done) {
    const saved = getSession(inBreakFor)
    const titles = saved?.completedChunkTitles ?? []
    if (saved && !titles.includes(title)) refresh(inBreakFor, { completedChunkTitles: [...titles, title] })
  }
}

function buildReport(summary: SessionSummary): SessionReport {
  // Quiz answers may have arrived after the summary was saved.
  const withQuiz = { ...summary, quizResults: listResults({ sessionId: summary.id }) }
  return {
    summary: withQuiz,
    topSites: topSites(withQuiz.distractions, 5, withQuiz.endedAt),
    quiz: quizScore(withQuiz.quizResults),
    weakTopics: listWeakTopics().slice(0, 5)
  }
}

export function initReport(): void {
  restore()
  void listTasks().then((tasks) => (taskStatus = new Map(tasks.map((t) => [t.id, t.status]))))

  bus.on('timer:phaseChanged', ({ from, to, sessionId }) => {
    const now = Date.now()
    if (to === 'study') {
      if (from === 'paused' && active) active.runningSince = now
      else {
        if (inBreakFor) setTimeout(((id) => () => refresh(id))(inBreakFor), 0)
        inBreakFor = null
        finishSession(now)
        startSession(sessionId)
      }
    } else if (to === 'paused' && from === 'study') {
      pauseSession(now)
    } else if (active && STUDY_ENDS.includes(to)) {
      finishSession(now)
      // A break follows: its quiz answers and finished tasks belong to this session.
      inBreakFor = to === 'idle' ? null : sessionId
    } else if (inBreakFor && to === 'idle') {
      // Break stopped: the quiz closes now; pick up its answers and skips.
      const id = inBreakFor
      inBreakFor = null
      setTimeout(() => refresh(id), 0)
    }
    persist()
  })

  // Save the running session's study time now and then, so a crash loses little.
  bus.on('timer:state', (s) => {
    if (s.phase === 'study' && active && Date.now() - lastPersist >= PERSIST_EVERY_MS) persist()
  })

  bus.on('tasks:chunkDone', ({ chunkId, title, done }) => creditChunk(chunkId, title, done))

  bus.on('rewards:sessionXp', ({ sessionId, xp }) => {
    const saved = getSession(sessionId)
    if (saved) refresh(sessionId, { xpEarned: saved.xpEarned + xp })
    else pendingXp.set(sessionId, (pendingXp.get(sessionId) ?? 0) + xp)
  })

  bus.on('tasks:changed', (tasks) => {
    for (const t of tasks) {
      if (t.status === 'done' && taskStatus.get(t.id) !== 'done') creditTask(t.id, t.title)
    }
    taskStatus = new Map(tasks.map((t) => [t.id, t.status]))
  })

  ipcMain.handle(IPC.report.session, (_e, id?: string) => {
    const summary = id ? getSession(id) : listSessions()[0]
    return summary ? buildReport(summary) : null
  })
  ipcMain.handle(IPC.report.sessions, () => listSessions().slice(0, 30))
  // "Share my week": a picture of the share card, copied or saved as a PNG.
  ipcMain.handle(IPC.report.shareImage, async (e, rect: { x: number; y: number; width: number; height: number }, action: 'copy' | 'save') => {
    const win = BrowserWindow.fromWebContents(e.sender)
    const r = { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) }
    if (!win || r.width <= 0 || r.height <= 0 || r.width > 4000 || r.height > 4000) return { ok: false }
    const image = await e.sender.capturePage(r)
    if (action === 'copy') {
      await clipboard.write([new ClipboardItem({ 'image/png': new Blob([new Uint8Array(image.toPNG())], { type: 'image/png' }) })])
      return { ok: true }
    }
    const result = await dialog.showSaveDialog(win, {
      defaultPath: join(app.getPath('downloads'), `StudyPaw-week-${new Date().toISOString().slice(0, 10)}.png`),
      filters: [{ name: 'PNG image', extensions: ['png'] }]
    })
    if (result.canceled || !result.filePath) return { ok: false }
    writeFileSync(result.filePath, image.toPNG())
    return { ok: true, path: result.filePath }
  })
  ipcMain.handle(IPC.report.learning, () => learning(listResults(), listWeakTopics()))
  ipcMain.handle(IPC.report.weekly, () =>
    weekly(
      listSessions()
        .filter((s) => !s.test)
        .map((s) => ({ ...s, quizResults: listResults({ sessionId: s.id }) })),
      getRewards().streakDays
    )
  )
}
