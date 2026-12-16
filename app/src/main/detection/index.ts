import { BrowserWindow } from 'electron'
import { activeWindow } from 'get-windows'
import { IPC } from '@shared/ipc'
import type { Classification, ClassifiedWindow, WindowInfo } from '@shared/types'
import { bus } from '../eventBus'
import { getSettings } from '../settings/store'
import { classifyByLists } from './classify'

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

// ---------- Extension point for ambiguous titles (AI plugs in here later) ----------

export type UnknownClassifier = (win: WindowInfo) => Promise<Classification>

let unknownClassifier: UnknownClassifier = async () => 'unknown'
/** Verdicts from the classifier, by title, so each title is only asked about once. */
const aiCache = new Map<string, Classification>()
const pending = new Set<string>()

/** Classify a window the lists can't decide. Returns "unknown" until an AI classifier is plugged in. */
export function classifyUnknown(win: WindowInfo): Promise<Classification> {
  return unknownClassifier(win)
}

/** Plug in the AI classifier (app/src/main/ai). Clears earlier verdicts. */
export function setUnknownClassifier(fn: UnknownClassifier): void {
  unknownClassifier = fn
  aiCache.clear()
}

/** Ask the classifier in the background; the verdict is used from the next poll on. */
function lookupUnknown(win: WindowInfo): Classification | undefined {
  const cached = aiCache.get(win.title)
  if (cached || pending.has(win.title)) return cached
  pending.add(win.title)
  classifyUnknown(win)
    .then((c) => {
      if (c !== 'unknown') aiCache.set(win.title, c)
    })
    .catch(() => {})
    .finally(() => pending.delete(win.title))
  return undefined
}

// ---------- Session overrides ----------

/** Treat this exact title as focus until the next study session starts. */
export function allowForSession(title: string): void {
  sessionAllowed.add(title)
}

export function clearSessionAllowed(): void {
  sessionAllowed.clear()
}

// ---------- Classification ----------

export function classify(win: WindowInfo, ownProcess = false): ClassifiedWindow {
  if (ownProcess) return { window: win, classification: 'focus', source: 'default' }

  const { allowlist, blocklist, useAi } = getSettings().detection
  const verdict = classifyByLists(win, { allowlist, blocklist }, sessionAllowed)
  if (verdict.classification !== 'unknown') {
    return { window: win, classification: verdict.classification, source: verdict.source }
  }
  if (useAi && win.title) {
    const ai = lookupUnknown(win)
    if (ai) return { window: win, classification: ai, source: 'ai' }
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

async function readActiveWindow(): ReturnType<typeof activeWindow> {
  const tryTitles = titlesUnavailableSince === null || Date.now() - titlesUnavailableSince > TITLE_RECHECK_MS
  if (tryTitles) {
    try {
      const result = await activeWindow({ accessibilityPermission: false, screenRecordingPermission: true })
      if (titlesUnavailableSince !== null) console.info('[detection] window titles available again')
      titlesUnavailableSince = null
      return result
    } catch (err) {
      if (process.platform !== 'darwin') throw err
      if (titlesUnavailableSince === null) {
        console.warn('[detection] no Screen Recording permission: using app names only (titles will be empty)')
      }
      titlesUnavailableSince = Date.now()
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
    const classified = classify(win, result.owner.processId === process.pid)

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

export function initDetection(): void {
  bus.on('timer:phaseChanged', ({ from, to }) => {
    // Session overrides last until a new study session begins.
    if (to === 'study' && from !== 'paused') clearSessionAllowed()
    studying = to === 'study'
    sync()
  })
  // Follow the "enabled" setting live.
  bus.on('settings:changed', sync)
  sync()
}
