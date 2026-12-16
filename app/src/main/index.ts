import { app, BrowserWindow, ipcMain, screen } from 'electron'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { IPC } from '@shared/ipc'
import type { SettingsPatch } from '@shared/settings'
import { bus } from './eventBus'
import { getSettings, setSettings } from './settings/store'
import { getTimerState, initTimer } from './timer'
import { initDetection } from './detection'
import { initTasks } from './tasks'
import { initAi } from './ai'
import { initReport } from './report'
import { initRewards } from './rewards'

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
  mainWindow.on('closed', () => (mainWindow = null))
  loadEntry(mainWindow, 'renderer')
}

const OVERLAY_SIZE = 200

function createOverlayWindow(): void {
  const { workArea } = screen.getPrimaryDisplay()
  const corner = getSettings().pet.corner
  const margin = 16
  const x = corner.endsWith('Left') ? workArea.x + margin : workArea.x + workArea.width - OVERLAY_SIZE - margin
  const y = corner.startsWith('top') ? workArea.y + margin : workArea.y + workArea.height - OVERLAY_SIZE - margin

  overlayWindow = new BrowserWindow({
    width: OVERLAY_SIZE,
    height: OVERLAY_SIZE,
    x,
    y,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    focusable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    webPreferences: { preload, sandbox: false, contextIsolation: true }
  })
  overlayWindow.setAlwaysOnTop(true, 'screen-saver')
  overlayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  // Click-through; forward lets the overlay still see mouse moves (for the "This is for study" button later).
  overlayWindow.setIgnoreMouseEvents(true, { forward: true })
  overlayWindow.on('closed', () => (overlayWindow = null))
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
  bus.on('timer:state', (s) => broadcast(IPC.timer.state, s))
  bus.on('pet:mood', (m) => broadcast(IPC.pet.setMood, m))
}

void app.whenReady().then(() => {
  registerCoreIpc()
  initTimer()
  initDetection()
  initTasks()
  initAi()
  initReport()
  initRewards()

  createMainWindow()
  createOverlayWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow()
      createOverlayWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
