import { app, BrowserWindow, ipcMain, screen } from 'electron'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { IPC } from '@shared/ipc'
import type { SettingsPatch } from '@shared/settings'
import type { Accessory, PetMood } from '@shared/types'
import { bus } from './eventBus'
import { getSettings, setSettings } from './settings/store'
import { getTimerState, initTimer } from './timer'
import { initDetection } from './detection'
import { initTasks } from './tasks'
import { initAi } from './ai'
import { initReport } from './report'
import { initRewards } from './rewards'
import { getPetMood, initEscalation } from './escalation'
import { initTray } from './tray'

const here = fileURLToPath(new URL('.', import.meta.url))
const preload = join(here, '../preload/index.mjs')

let mainWindow: BrowserWindow | null = null
let overlayWindow: BrowserWindow | null = null

/** Load one of the renderer entries (renderer | overlay) in dev or prod. */
function loadEntry(win: BrowserWindow, entry: 'renderer' | 'overlay'): void {
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) {
    void win.loadURL(`${devUrl}/${entry}/index.html`)
  } else {
    void win.loadFile(join(here, `../renderer/${entry}/index.html`))
  }
}

function createMainWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 800,
    minHeight: 560,
    title: 'StudyPaw',
    show: false,
    webPreferences: { preload, sandbox: false, contextIsolation: true }
  })
  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => {
    mainWindow = null
    // The overlay is also a window, so 'window-all-closed' never fires while it
    // exists: quit when the main window closes (macOS keeps running, as usual).
    if (process.platform !== 'darwin') app.quit()
  })
  loadEntry(mainWindow, 'renderer')
}

/** Place the overlay in its corner at its size, and show/hide it, from settings. */
function layoutOverlay(): void {
  if (!overlayWindow) return
  const { corner, size, visible, alwaysShow } = getSettings().pet
  // The pet hides while the timer is idle, unless "always show" is on.
  const show = visible && (alwaysShow || getTimerState().phase !== 'idle')
  const { workArea } = screen.getPrimaryDisplay()
  const margin = 16
  const x = corner.endsWith('Left') ? workArea.x + margin : workArea.x + workArea.width - size - margin
  const y = corner.startsWith('top') ? workArea.y + margin : workArea.y + workArea.height - size - margin
  overlayWindow.setBounds({ x, y, width: size, height: size })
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
      preload,
      sandbox: false,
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
  bus.on('timer:state', (s) => broadcast(IPC.timer.state, s))
  bus.on('pet:mood', (m) => broadcast(IPC.pet.setMood, m))

  // Preview from the Settings debug controls: the renderer invokes the same
  // channels the overlay listens on, and main re-broadcasts them.
  ipcMain.handle(IPC.pet.setMood, (_e, mood: PetMood) => bus.emit('pet:mood', mood))
  ipcMain.handle(IPC.pet.accessories, (_e, items: Accessory[]) => broadcast(IPC.pet.accessories, items))
}

void app.whenReady().then(() => {
  registerCoreIpc()
  initTimer()
  initDetection()
  initTasks()
  initAi()
  initReport()
  initRewards()
  initEscalation()

  createMainWindow()
  createOverlayWindow()
  initTray({
    showMain: () => {
      if (!mainWindow) createMainWindow()
      else {
        if (mainWindow.isMinimized()) mainWindow.restore()
        mainWindow.show()
        mainWindow.focus()
      }
    }
  })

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
