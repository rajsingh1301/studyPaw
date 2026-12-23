import { BrowserWindow, ipcMain } from 'electron'
import { IPC } from '@shared/ipc'
import { bus } from '../eventBus'
import { siteName } from '../report/compute'
import { listOverrides } from '../report/overrideLog'
import { getSettings, setSettings } from '../settings/store'
import { dataPath, readJson, writeJson } from '../storage/jsonFile'
import { matchesTerm } from './classify'

// Smart allowlist: when the same site is marked "This is for study" in two or
// more sessions, the pup offers to always allow it, so StudyPaw learns the
// student's study sources. Ambiguous sites (YouTube, Reddit) are never offered:
// allowing them outright would wave every video through.

const SESSIONS_NEEDED = 2
const file = () => dataPath('allow-suggestions.json')

interface Stored {
  dismissed: string[]
}

function stored(): Stored {
  const raw = readJson(file()) as Partial<Stored> | undefined
  return { dismissed: Array.isArray(raw?.dismissed) ? raw.dismissed : [] }
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** Sites to offer now. */
export function allowSuggestions(): string[] {
  const { allowlist, ambiguous } = getSettings().detection
  const { dismissed } = stored()
  const sessionsBySite = new Map<string, Set<string>>()
  for (const o of listOverrides()) {
    const site = siteName(o.window)
    if (!site || site === 'Unknown') continue
    const sessions = sessionsBySite.get(site) ?? new Set()
    sessions.add(o.sessionId)
    sessionsBySite.set(site, sessions)
  }
  return [...sessionsBySite.entries()]
    .filter(([, sessions]) => sessions.size >= SESSIONS_NEEDED)
    .map(([site]) => site)
    .filter((site) => !ambiguous.some((a) => matchesTerm(site, a)))
    .filter((site) => !allowlist.some((a) => same(a, site) || matchesTerm(site, a)))
    .filter((site) => !dismissed.some((d) => same(d, site)))
}

function broadcast(): string[] {
  const list = allowSuggestions()
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send(IPC.detection.suggestionsChanged, list)
  return list
}

export function initAllowSuggestions(): void {
  bus.on('pet:override', () => {
    const before = new Set(allowSuggestions())
    // The override was just logged; see if it made a site a regular.
    setTimeout(() => {
      const list = broadcast()
      const fresh = list.find((s) => !before.has(s))
      if (fresh) bus.emit('pet:say', { text: `You keep using “${fresh}” for study. Want me to always allow it? Say yes in StudyPaw. 🐾`, ms: 8000 })
    }, 0)
  })

  ipcMain.handle(IPC.detection.suggestions, () => allowSuggestions())
  ipcMain.handle(IPC.detection.acceptSuggestion, (_e, site: string) => {
    const name = String(site).trim().slice(0, 80)
    if (name) setSettings({ detection: { allowlist: [...getSettings().detection.allowlist, name] } })
    return broadcast()
  })
  ipcMain.handle(IPC.detection.dismissSuggestion, (_e, site: string) => {
    const s = stored()
    writeJson(file(), { dismissed: [...s.dismissed, String(site).trim().slice(0, 80)] })
    return broadcast()
  })
}
