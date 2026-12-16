import { app, Menu, nativeImage, Notification, Tray } from 'electron'
import type { TimerPhase } from '@shared/types'
import { getLastExternalWindow } from '../detection'
import { allowCurrentForStudy } from '../escalation'
import { bus } from '../eventBus'
import type { SettingsPatch } from '@shared/settings'
import { getSettings, setSettings } from '../settings/store'
import { getTimerState, pauseTimer, resumeTimer, startTimer } from '../timer'
import { PAW_COLOR16, PAW_COLOR32, PAW_TEMPLATE16, PAW_TEMPLATE32 } from './icons'

// Tray / menu bar icon: timer controls, "This is for study", show/hide the
// pet and quit, without switching to the StudyPaw window.

let tray: Tray | null = null
let showMain: () => void = () => {}
let shownTitle: string | null = null

const PHASE_LABEL: Record<TimerPhase, string> = {
  idle: 'Not studying',
  study: 'Studying',
  break: 'On a break',
  longBreak: 'On a long break',
  paused: 'Paused'
}

function icon(): Electron.NativeImage {
  const mac = process.platform === 'darwin'
  const img = nativeImage.createFromBuffer(Buffer.from(mac ? PAW_TEMPLATE16 : PAW_COLOR16, 'base64'))
  img.addRepresentation({ scaleFactor: 2, buffer: Buffer.from(mac ? PAW_TEMPLATE32 : PAW_COLOR32, 'base64') })
  if (mac) img.setTemplateImage(true)
  return img
}

function truncate(text: string, max = 40): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

function allow(): void {
  const result = allowCurrentForStudy()
  if (!result.ok && Notification.isSupported()) {
    new Notification({ title: 'StudyPaw', body: result.message }).show()
  }
}

function rebuild(): void {
  if (!tray) return
  const { phase, sessionNumber } = getTimerState()
  const studying = phase === 'study'
  const title = studying ? getLastExternalWindow()?.title : undefined
  shownTitle = title ?? null

  const status = studying ? `${PHASE_LABEL[phase]} · session ${sessionNumber}` : PHASE_LABEL[phase]
  const timerItem: Electron.MenuItemConstructorOptions =
    phase === 'idle'
      ? { label: '▶ Start studying', click: () => startTimer() }
      : phase === 'paused'
        ? { label: '▶ Resume', click: () => resumeTimer() }
        : { label: '⏸ Pause', click: () => pauseTimer() }
  const petShown = getSettings().pet.visible

  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: status, enabled: false },
      timerItem,
      { type: 'separator' },
      {
        label: title ? `🐾 This is for study: ${truncate(title)}` : '🐾 This is for study',
        enabled: studying && Boolean(title),
        click: allow
      },
      {
        label: 'Show pet',
        type: 'checkbox',
        checked: petShown,
        click: () => {
          const patch: SettingsPatch = { pet: { visible: !petShown } }
          setSettings(patch)
        }
      },
      { type: 'separator' },
      { label: 'Open StudyPaw', click: () => showMain() },
      { label: 'Quit StudyPaw', click: () => app.quit() }
    ])
  )
  tray.setToolTip(`StudyPaw — ${status}`)
}

export function initTray(options: { showMain: () => void }): void {
  showMain = options.showMain
  tray = new Tray(icon())
  // Windows/Linux: a left click opens the app; the menu is on right click.
  if (process.platform !== 'darwin') tray.on('click', () => showMain())

  bus.on('timer:phaseChanged', rebuild)
  bus.on('settings:changed', rebuild)
  bus.on('detection:window', () => {
    // Keep the menu's window title current, but only rebuild when it changes.
    const title = getLastExternalWindow()?.title ?? null
    if (title !== shownTitle) rebuild()
  })
  rebuild()
}
