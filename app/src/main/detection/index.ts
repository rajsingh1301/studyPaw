import { BrowserWindow, ipcMain, shell } from 'electron'
import { activeWindow } from 'get-windows'
import { IPC } from '@shared/ipc'
import type { Classification, ClassifiedWindow, FocusGuide, WindowInfo } from '@shared/types'
import { bus } from '../eventBus'
import { getSettings } from '../settings/store'
import { classifyByLists, matchesTerm, normalizeTitle } from './classify'
import { initAllowSuggestions } from './suggestions'

// Distraction detection (feature 3). During study phases only, reads the active window every second and
// emits WindowInfo ('detection:window') and its ClassifiedWindow
// ('detection:classified') on the bus and over IPC.
//
// Privacy: only the window title and app name are read — never the URL
// (accessibilityPermission: false) and never screenshots. Nothing is stored.

const POLL_MS = 1000

let timer: NodeJS.Timeout | null = null
let running = false
let lastError: string | null = null

/** Titles the user marked "This is for study" during the current session. */
const sessionAllowed = new Set<string>()

// ---------- Extension point for unknown/ambiguous titles (AI plugs in here) ----------

export type UnknownClassifier = (win: WindowInfo) => Promise<Classification>

let unknownClassifier: UnknownClassifier = async () => 'unknown'

/**
 * Classifier verdicts by title, so each title is asked about once. They last
 * across study sessions (the same tab for the same task gets the same answer,
 * and asking again would only spend the AI limit) for up to VERDICT_TTL_MS, and
 * are dropped when the current task changes. An "unknown" verdict (AI couldn't
 * answer, e.g. offline) is retried after a minute. Kept in memory only: window
 * titles are never written to disk.
 */
const aiCache = new Map<string, { verdict: Classification; at: number }>()
const pending = new Set<string>()
const UNKNOWN_RETRY_MS = 60_000
const VERDICT_TTL_MS = 8 * 60 * 60_000
const MAX_VERDICTS = 2000
/** Bumped when verdicts are dropped, so an answer still on its way for the old task is ignored. */
let verdictGeneration = 0

function dropVerdicts(): void {
  aiCache.clear()
  verdictGeneration++
}

function remember(key: string, verdict: Classification): void {
  aiCache.delete(key)
  // Oldest first (insertion order): make room by forgetting the oldest.
  if (aiCache.size >= MAX_VERDICTS) aiCache.delete(aiCache.keys().next().value as string)
  aiCache.set(key, { verdict, at: Date.now() })
}

/** Classify a window the lists can't decide (only its title is used). "unknown" if no AI is plugged in. */
export function classifyUnknown(win: WindowInfo): Promise<Classification> {
  return unknownClassifier(win)
}

/** Plug in the AI classifier (app/src/main/ai). Clears earlier verdicts. */
export function setUnknownClassifier(fn: UnknownClassifier): void {
  unknownClassifier = fn
  dropVerdicts()
}

/**
 * Cached verdict for this title, asking the classifier in the background on a
 * miss. Returns undefined while the first answer is pending.
 */
function lookupUnknown(win: WindowInfo): Classification | undefined {
  const key = normalizeTitle(win.title)
  const cached = aiCache.get(key)
  const age = cached ? Date.now() - cached.at : Infinity
  const fresh = cached && age < (cached.verdict === 'unknown' ? UNKNOWN_RETRY_MS : VERDICT_TTL_MS)
  if (fresh || pending.has(key)) return cached?.verdict
  pending.add(key)
  const generation = verdictGeneration
  classifyUnknown(win)
    .catch((): Classification => 'unknown')
    .then((verdict) => {
      if (generation === verdictGeneration) remember(key, verdict)
    })
    .finally(() => pending.delete(key))
  return cached?.verdict
}

// ---------- Session overrides ----------

/** Treat this exact title as focus until the next study session starts. */
export function allowForSession(title: string): void {
  sessionAllowed.add(normalizeTitle(title))
}

/** New study session: forget overrides and the last window (AI verdicts stay, see aiCache). */
export function resetSession(): void {
  sessionAllowed.clear()
  lastExternal = null
}

/** Last window seen that is not StudyPaw itself (what "This is for study" applies to). */
let lastExternal: WindowInfo | null = null

export function getLastExternalWindow(): WindowInfo | null {
  return lastExternal
}

// ---------- The current task's focus guide ("Plan my day") ----------

/** Where to stay and what to avoid for the task being studied: added to the allow/block lists. */
let taskFocus: FocusGuide = { stayOn: [], avoid: [] }

export function setTaskFocus(guide: FocusGuide | null): void {
  taskFocus = guide ? { stayOn: [...guide.stayOn], avoid: [...guide.avoid] } : { stayOn: [], avoid: [] }
}

/**
 * The current task changed: AI verdicts were given for the old task ("a physics
 * lecture is study" stops being true when the task is DP), so ask again.
 */
export function forgetAiVerdicts(): void {
  dropVerdicts()
}

// ---------- Classification ----------

export function classify(win: WindowInfo, ownProcess = false): ClassifiedWindow {
  if (ownProcess) return { window: win, classification: 'focus', source: 'default' }

  const settings = getSettings().detection
  const { ambiguous, useAi } = settings
  // "Stay on YouTube" must not wave through every video: ambiguous sites stay with the AI.
  const stayOn = taskFocus.stayOn.filter((place) => !ambiguous.some((site) => matchesTerm(place, site)))
  const allowlist = [...settings.allowlist, ...stayOn]
  const blocklist = [...settings.blocklist, ...taskFocus.avoid]
  const verdict = classifyByLists(win, { allowlist, blocklist, ambiguous }, sessionAllowed)
  if (verdict.classification !== 'unknown') {
    return { window: win, classification: verdict.classification, source: verdict.source }
  }

  // Unknown or ambiguous: ask the AI (title only). Ambiguous sites count as a
  // distraction when the AI is off or can't answer; other unknowns as unknown.
  const ai = useAi && win.title ? lookupUnknown(win) : undefined
  if (ai && ai !== 'unknown') return { window: win, classification: ai, source: 'ai' }
  if (verdict.source === 'ambiguous') {
    const waitingForAi = useAi && win.title && ai === undefined
    return { window: win, classification: waitingForAi ? 'unknown' : 'distraction', source: 'ambiguous' }
  }
  return { window: win, classification: 'unknown', source: 'default' }
}

// ---------- Polling ----------

function send(channel: string, payload: unknown): void {
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send(channel, payload)
}

// macOS needs the Screen Recording permission to read window titles. Without
// it, keep working on app names alone and re-check for the permission now and then.
const TITLE_RECHECK_MS = 30_000
let titlesUnavailableSince: number | null = null
/** Whether window titles can be read (macOS permission); null until known or on other platforms. */
let titlesOk: boolean | null = null

function setTitlesOk(ok: boolean): void {
  if (process.platform !== 'darwin' || titlesOk === ok) return
  titlesOk = ok
  send(IPC.detection.titlesChanged, ok)
}

async function readActiveWindow(): ReturnType<typeof activeWindow> {
  const tryTitles = titlesUnavailableSince === null || Date.now() - titlesUnavailableSince > TITLE_RECHECK_MS
  if (tryTitles) {
    try {
      const result = await activeWindow({ accessibilityPermission: false, screenRecordingPermission: true })
      if (titlesUnavailableSince !== null) console.info('[detection] window titles available again')
      titlesUnavailableSince = null
      setTitlesOk(true)
      return result
    } catch (err) {
      if (process.platform !== 'darwin') throw err
      if (titlesUnavailableSince === null) {
        console.warn('[detection] no Screen Recording permission: using app names only (titles will be empty)')
      }
      titlesUnavailableSince = Date.now()
      setTitlesOk(false)
    }
  }
  return activeWindow({ accessibilityPermission: false, screenRecordingPermission: false })
}

async function poll(): Promise<void> {
  try {
    const result = await readActiveWindow()
    lastError = null
    if (!result) return
    const win: WindowInfo = { app: result.owner.name, title: result.title, timestamp: Date.now() }
    const own = result.owner.processId === process.pid
    if (!own) {
      lastExternal = win
      if (result.bounds) bus.emit('detection:bounds', result.bounds)
    }
    const classified = classify(win, own)

    bus.emit('detection:window', win)
    send(IPC.detection.window, win)
    bus.emit('detection:classified', classified)
    send(IPC.detection.classified, classified)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (msg !== lastError) console.warn('[detection] could not read active window:', msg)
    lastError = msg
  }
}

function loop(): void {
  if (!running) return
  void poll().finally(() => {
    if (running) timer = setTimeout(loop, POLL_MS)
  })
}

export function start(): void {
  if (running) return
  running = true
  loop()
}

export function stop(): void {
  running = false
  if (timer) clearTimeout(timer)
  timer = null
}

export function isRunning(): boolean {
  return running
}

let studying = false

/** Watch windows only while studying and detection is switched on. */
function sync(): void {
  if (studying && getSettings().detection.enabled) start()
  else stop()
}

/** macOS: check once at startup whether titles are readable (also adds StudyPaw to the permission list). */
async function checkTitlePermission(): Promise<void> {
  if (process.platform !== 'darwin') return
  try {
    await activeWindow({ accessibilityPermission: false, screenRecordingPermission: true })
    setTitlesOk(true)
  } catch {
    titlesUnavailableSince = Date.now()
    setTitlesOk(false)
  }
}

export function initDetection(): void {
  ipcMain.handle(IPC.detection.titlesAvailable, () => titlesOk)
  ipcMain.handle(IPC.detection.openPermissionSettings, () =>
    shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture')
  )
  void checkTitlePermission()
  initAllowSuggestions()

  bus.on('timer:phaseChanged', ({ from, to }) => {
    // Session overrides last until a new study session begins.
    if (to === 'study' && from !== 'paused') resetSession()
    studying = to === 'study'
    sync()
  })
  // Follow the "enabled" setting live.
  bus.on('settings:changed', sync)
  sync()
}
