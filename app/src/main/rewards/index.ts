import { app, BrowserWindow, ipcMain, Notification } from 'electron'
import { IPC } from '@shared/ipc'
import type { Accessory, RewardsState } from '@shared/types'
import { cheerPet } from '../escalation'
import { bus } from '../eventBus'
import { listResults } from '../quiz/store'
import { isTestMode, savedTimer } from '../timer'
import { dataPath, readJson, writeJson } from '../storage/jsonFile'
import {
  addXp,
  cheerSeconds,
  currentStreak,
  EMPTY,
  recordFullSession,
  view,
  XP_CORRECT_ANSWER,
  XP_FULL_SESSION,
  XP_PER_FOCUSED_MINUTE,
  type StoredRewards
} from './rules'

// Streaks + rewards (feature 10): pet XP from focused minutes and correct quiz
// answers, levels, accessory unlocks, and a daily streak of full sessions.
// Stored in <userData>/data/rewards.json.

/** A study phase counts as "full" if it ran down to (almost) zero rather than being skipped/stopped. */
const FULL_SESSION_SLACK_MS = 1500

const ACCESSORY_NAMES: Record<Accessory, string> = { hat: 'party hat', scarf: 'scarf', glasses: 'glasses', bowtie: 'bow tie' }

let stored: StoredRewards = EMPTY

interface ActiveSession {
  id: string
  studyMs: number
  runningSince: number | null
  /** Last remaining time seen while studying (to tell a finished session from a skipped one). */
  lastRemainingMs: number
  distractedMs: number
  /** Test-mode sessions earn nothing. */
  test: boolean
}
let active: ActiveSession | null = null
/** Session whose break is running (its quiz is scored when the break ends). */
let inBreakFor: string | null = null
/** Test-mode sessions, whose quiz earns no XP either. */
const testSessions = new Set<string>()

const file = () => dataPath('rewards.json')

// The session in progress survives a quit or crash (the timer restores it paused).
const activeFile = () => dataPath('rewards-active.json')
const PERSIST_EVERY_MS = 10_000
let lastPersist = 0

function persist(): void {
  const now = Date.now()
  lastPersist = now
  const session = active
    ? {
        ...active,
        studyMs: active.studyMs + (active.runningSince != null ? now - active.runningSince : 0),
        runningSince: null,
        // Infinity doesn't survive JSON.
        lastRemainingMs: Number.isFinite(active.lastRemainingMs) ? active.lastRemainingMs : null
      }
    : null
  writeJson(activeFile(), { session, inBreakFor, testSessions: [...testSessions] })
}

function restoreSession(): void {
  const timer = savedTimer()
  const raw = readJson(activeFile()) as
    | { session?: (Omit<ActiveSession, 'lastRemainingMs'> & { lastRemainingMs: number | null }) | null; inBreakFor?: string | null; testSessions?: string[] }
    | undefined
  if (!timer || !raw) return
  for (const id of raw.testSessions ?? []) testSessions.add(id)
  if (timer.phase === 'study' && raw.session?.id === timer.sessionId) {
    active = { ...raw.session, runningSince: null, lastRemainingMs: raw.session.lastRemainingMs ?? Infinity }
  } else if (timer.phase !== 'study' && raw.inBreakFor === timer.sessionId) {
    inBreakFor = timer.sessionId
  }
}

function load(): StoredRewards {
  const raw = readJson(file()) as Partial<StoredRewards> | undefined
  return raw && typeof raw === 'object' ? { ...EMPTY, ...raw } : { ...EMPTY }
}

export function getRewards(): RewardsState {
  return view(stored)
}

function send(channel: string, payload: unknown): void {
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send(channel, payload)
}

function commit(next: StoredRewards, unlocked: Accessory[] = []): void {
  stored = next
  writeJson(file(), stored)
  const state = getRewards()
  bus.emit('rewards:changed', state)
  send(IPC.rewards.changed, state)
  send(IPC.pet.accessories, state.equipped)
  if (unlocked.length && Notification.isSupported()) {
    const names = unlocked.map((a) => ACCESSORY_NAMES[a]).join(' and ')
    new Notification({ title: `Level ${state.level}! 🐾`, body: `Your pup unlocked the ${names} — it's wearing it now.` }).show()
  }
}

function award(xp: number, reason: string, base = stored, sessionId?: string): void {
  const { next, unlocked } = addXp(base, xp, reason)
  commit(next, unlocked)
  if (sessionId && xp > 0) bus.emit('rewards:sessionXp', { sessionId, xp })
}

// ---------- Sessions ----------

function pause(now: number): void {
  if (active?.runningSince != null) {
    active.studyMs += now - active.runningSince
    active.runningSince = null
  }
}

/** Study phase over: XP for focused minutes (+ bonus and streak day if it was a full session). */
function finishSession(now: number, stopped: boolean): void {
  const session = active
  if (!session) return
  pause(now)
  active = null
  if (session.test) return
  // Wait for other listeners (escalation closes any open distraction first).
  setTimeout(() => {
    const full = !stopped && session.lastRemainingMs <= FULL_SESSION_SLACK_MS
    const focusedMinutes = Math.floor(Math.max(0, session.studyMs - session.distractedMs) / 60_000)
    const xp = focusedMinutes * XP_PER_FOCUSED_MINUTE + (full ? XP_FULL_SESSION : 0)
    const base = full ? recordFullSession(stored) : stored
    if (xp > 0) award(xp, full ? `${focusedMinutes} focused min + full session` : `${focusedMinutes} focused min`, base, session.id)
    else if (base !== stored) commit(base)
  }, 0)
}

/** Break over: +XP per correct quiz answer for the session before it (once). */
function scoreQuiz(sessionId: string): void {
  if (stored.quizAwarded.includes(sessionId) || testSessions.delete(sessionId)) return
  const correct = listResults({ sessionId }).filter((r) => r.correct && !r.skipped).length
  const quizAwarded = [...stored.quizAwarded, sessionId].slice(-100)
  if (correct > 0) award(correct * XP_CORRECT_ANSWER, `${correct} correct quiz answer${correct === 1 ? '' : 's'}`, { ...stored, quizAwarded }, sessionId)
  else commit({ ...stored, quizAwarded })
}

export function initRewards(): void {
  stored = load()
  restoreSession()

  bus.on('timer:state', (s) => {
    if (active && s.phase === 'study') {
      active.lastRemainingMs = s.remainingMs
      if (Date.now() - lastPersist >= PERSIST_EVERY_MS) persist()
    }
  })

  bus.on('timer:phaseChanged', ({ from, to, sessionId }) => {
    const now = Date.now()
    if (to === 'study' && from === 'paused' && active) {
      active.runningSince = now
      return
    }
    if (to === 'study') {
      if (inBreakFor) {
        const id = inBreakFor
        setTimeout(() => scoreQuiz(id), 0) // after the quiz closes and logs its skips
      }
      inBreakFor = null
      active = { id: sessionId, studyMs: 0, runningSince: now, lastRemainingMs: Infinity, distractedMs: 0, test: isTestMode() }
      if (active.test) testSessions.add(sessionId)
      // A good streak: the pup starts the session happy (after escalation resets its mood).
      const cheer = cheerSeconds(currentStreak(stored))
      if (cheer) setTimeout(() => cheerPet(cheer * 1000), 0)
      return
    }
    if (to === 'paused' && from === 'study') return pause(now)
    if (active && (to === 'break' || to === 'longBreak' || to === 'idle')) {
      finishSession(now, to === 'idle')
      inBreakFor = to === 'idle' ? null : sessionId
      return
    }
    if (inBreakFor && to === 'idle') {
      const id = inBreakFor
      inBreakFor = null
      setTimeout(() => scoreQuiz(id), 0)
    }
  })

  // After the handler above has updated the session (listeners run in the order they were added).
  bus.on('timer:phaseChanged', persist)

  bus.on('distraction:ended', (e) => {
    if (active && e.sessionId === active.id && !e.overridden && e.endedAt) active.distractedMs += e.endedAt - e.startedAt
  })

  // Give every newly loaded window (notably the pet overlay) the equipped accessories.
  app.on('browser-window-created', (_e, win) => {
    win.webContents.on('did-finish-load', () => win.webContents.send(IPC.pet.accessories, getRewards().equipped))
  })

  ipcMain.handle(IPC.rewards.get, () => getRewards())
  ipcMain.handle(IPC.rewards.equip, (_e, items: Accessory[]) => {
    const unlocked = getRewards().unlocked
    const equipped = (Array.isArray(items) ? items : []).filter((a, i, all) => unlocked.includes(a) && all.indexOf(a) === i)
    commit({ ...stored, equipped })
    return getRewards()
  })
}
