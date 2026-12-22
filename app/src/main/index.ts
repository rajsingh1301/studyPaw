import { app, BrowserWindow, ipcMain, screen, shell } from 'electron'
import { IPC } from '@shared/ipc'
import type { SettingsPatch } from '@shared/settings'
import type { Accessory, PetMood, PetSpeech } from '@shared/types'
import { followWindow, petDisplay } from './display'
import { bus } from './eventBus'
import { loadEntry, preloadPath } from './windows'
import { getSettings, setSettings } from './settings/store'
import { getTimerState, initTimer } from './timer'
import { initDetection } from './detection'
import { initTasks } from './tasks'
import { initAi } from './ai'
import { initReport } from './report'
import { initRewards } from './rewards'
import { getPetMood, initEscalation } from './escalation'
import { initTray } from './tray'
import { initQuiz } from './quiz'
import { initNotion } from './notion'
import { initAgenda } from './ai/agenda'

let mainWindow: BrowserWindow | null = null
let overlayWindow: BrowserWindow | null = null

function createMainWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 800,
    minHeight: 560,
    title: 'StudyPaw',
    show: false,
    webPreferences: { preload: preloadPath, sandbox: true, contextIsolation: true }
  })
  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => {
    mainWindow = null
    // The overlay is also a window, so 'window-all-closed' never fires while it
    // exists. Closing the main window quits StudyPaw on every platform, so the
    // pet never lingers on screen with no obvious way to get rid of it.
    app.quit()
  })
  loadEntry(mainWindow, 'renderer')
}

/** The pup's speech bubble, while it's talking. */
let speech: { text: string; timer: NodeJS.Timeout } | null = null
/** Extra width for the speech bubble next to the pet. */
const SPEECH_WIDTH = 250
const SPEECH_MIN_HEIGHT = 150

/** Place the overlay in its corner at its size, and show/hide it, from settings. */
function layoutOverlay(): void {
  if (!overlayWindow) return
  const { corner, size, visible, alwaysShow } = getSettings().pet
  // The pet hides while the timer is idle, unless "always show" is on (or it has something to say).
  const show = visible && (alwaysShow || getTimerState().phase !== 'idle' || speech !== null)
  const { workArea } = petDisplay()
  const margin = 16
  // While talking the window grows towards the middle of the screen; the pet itself stays put.
  const width = speech ? size + SPEECH_WIDTH : size
  const height = speech ? Math.max(size, SPEECH_MIN_HEIGHT) : size
  const x = corner.endsWith('Left') ? workArea.x + margin : workArea.x + workArea.width - width - margin
  const y = corner.startsWith('top') ? workArea.y + margin : workArea.y + workArea.height - height - margin
  overlayWindow.setBounds({ x, y, width, height })
  if (show && !overlayWindow.isVisible()) overlayWindow.showInactive()
  if (!show && overlayWindow.isVisible()) overlayWindow.hide()
}

function createOverlayWindow(): void {
  overlayWindow = new BrowserWindow({
    width: 160,
    height: 160,
    show: false,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    focusable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    webPreferences: {
      preload: preloadPath,
      sandbox: true,
      contextIsolation: true,
      // The pet must be able to bark without a click first.
      autoplayPolicy: 'no-user-gesture-required'
    }
  })
  // Highest level so it stays above full-screen apps too.
  overlayWindow.setAlwaysOnTop(true, 'screen-saver')
  overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  // Click-through; forward lets the overlay still see mouse moves (for the "This is for study" button later).
  overlayWindow.setIgnoreMouseEvents(true, { forward: true })
  overlayWindow.on('closed', () => (overlayWindow = null))
  overlayWindow.once('ready-to-show', layoutOverlay)
  // Tell a freshly (re)loaded overlay what mood the pet is in.
  overlayWindow.webContents.on('did-finish-load', () => overlayWindow?.webContents.send(IPC.pet.setMood, getPetMood()))
  loadEntry(overlayWindow, 'overlay')
}

/** The pup says `text` in a bubble for `ms`, then the bubble goes away. */
function petSay(text: string, ms: number): void {
  if (speech) clearTimeout(speech.timer)
  if (!getSettings().pet.visible) return
  speech = {
    text,
    timer: setTimeout(() => {
      speech = null
      overlayWindow?.webContents.send(IPC.pet.say, null)
      layoutOverlay()
    }, ms)
  }
  layoutOverlay()
  const side = getSettings().pet.corner.endsWith('Left') ? 'right' : 'left'
  overlayWindow?.webContents.send(IPC.pet.say, { text, side } satisfies PetSpeech)
}

/** Send a push message to every open window. */
export function broadcast(channel: string, payload: unknown): void {
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send(channel, payload)
}

function registerCoreIpc(): void {
  ipcMain.handle(IPC.settings.get, () => getSettings())
  ipcMain.handle(IPC.settings.set, (_e, patch: SettingsPatch) => setSettings(patch))
  ipcMain.handle(IPC.timer.get, () => getTimerState())

  bus.on('settings:changed', (s) => broadcast(IPC.settings.changed, s))
  bus.on('settings:changed', () => layoutOverlay())
  bus.on('timer:phaseChanged', () => layoutOverlay())
  // Follow the user to another screen, and re-place when screens are added, removed or resized.
  bus.on('detection:bounds', (b) => followWindow(b) && layoutOverlay())
  screen.on('display-added', () => layoutOverlay())
  screen.on('display-removed', () => layoutOverlay())
  screen.on('display-metrics-changed', () => layoutOverlay())
  bus.on('timer:state', (s) => broadcast(IPC.timer.state, s))
  bus.on('pet:mood', (m) => broadcast(IPC.pet.setMood, m))
  bus.on('pet:say', ({ text, ms }) => petSay(text, ms))

  // Preview from the Settings debug controls: the renderer invokes the same
  // channels the overlay listens on, and main re-broadcasts them.
  ipcMain.handle(IPC.pet.setMood, (_e, mood: PetMood) => bus.emit('pet:mood', mood))
  ipcMain.handle(IPC.pet.accessories, (_e, items: Accessory[]) => broadcast(IPC.pet.accessories, items))
}

/**
 * No window may open other windows, navigate away from the app's own pages or
 * embed webviews. Web links open in the default browser instead.
 */
function lockDownWebContents(): void {
  app.on('web-contents-created', (_e, contents) => {
    contents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
      return { action: 'deny' }
    })
    contents.on('will-navigate', (event, url) => {
      event.preventDefault()
      if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    })
    contents.on('will-attach-webview', (event) => event.preventDefault())
  })
}

// Log unexpected errors instead of crashing: the timer and pet keep running.
process.on('uncaughtException', (err) => console.error('[main] uncaught error:', err))
process.on('unhandledRejection', (reason) => console.error('[main] unhandled rejection:', reason))

lockDownWebContents()

void app.whenReady().then(() => {
  registerCoreIpc()
  initTimer()
  initDetection()
  initTasks()
  initAi()
  initReport()
  initRewards()
  initEscalation()
  initQuiz()
  initAgenda()

  const showMain = (): void => {
    if (!mainWindow) createMainWindow()
    else {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.show()
      mainWindow.focus()
    }
  }
  initNotion({ showMain })

  createMainWindow()
  createOverlayWindow()
  initTray({ showMain })

  // macOS Dock click: bring back whichever window is gone (the overlay may still exist).
  app.on('activate', () => {
    if (!mainWindow) createMainWindow()
    else mainWindow.show()
    if (!overlayWindow) createOverlayWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
