import { app, BrowserWindow, ipcMain, shell } from 'electron'
import { IPC } from '@shared/ipc'
import type { NotionStatus } from '@shared/types'
import { makeAgenda } from '../ai/agenda'
import { notionAvailable } from '../ai/client'
import { refreshTasks, registerTaskSource } from '../tasks'
import { NotionApi, NotionError } from './api'
import { cancelConnect, connect, connectWithKey, forgetAuth, getAuth, isConnecting, loadAuth, refreshAuth } from './auth'
import { NotionTaskSource } from './source'

// Notion connector: tasks and to-dos from the user's Notion show up in
// StudyPaw's task list (feature 6, TaskSource "notion").
//   connect    one click: browser sign-in, then an automatic first sync
//   sync       on connect, at launch, every 10 minutes and on "Sync now"
//   done       ticking a Notion task in StudyPaw ticks it in Notion too

const SYNC_EVERY_MS = 10 * 60_000

/** Dev/testing only: point at a fake Notion. Ignored in the packaged app. */
const baseUrl = () => (!app.isPackaged && process.env.STUDYPAW_NOTION_API_URL) || 'https://api.notion.com'

const api = new NotionApi({ baseUrl: baseUrl(), token: () => getAuth()?.accessToken ?? null, refresh: refreshAuth })
let source: NotionTaskSource
let syncing: Promise<void> | null = null
/** Whether one-click sign-in is set up on the server (checked at launch and before connecting). */
let oneClick: boolean | null = null

async function checkOneClick(): Promise<boolean> {
  const available = await notionAvailable()
  oneClick = available.ok
  return available.ok
}
let lastError: string | undefined

export function getNotionStatus(): NotionStatus {
  const auth = getAuth()
  const summary = source.summary()
  return {
    connected: Boolean(auth),
    ...(auth?.workspaceName ? { workspaceName: auth.workspaceName } : {}),
    syncing: syncing !== null,
    ...(source.syncedAt ? { lastSyncAt: source.syncedAt } : {}),
    openTasks: auth ? summary.openTasks : 0,
    lists: auth ? summary.lists : [],
    ...(lastError ? { error: lastError } : {}),
    connecting: isConnecting(),
    oneClick,
    ...(auth ? { method: auth.method ?? 'oauth' } : {})
  }
}

function broadcast(): NotionStatus {
  const status = getNotionStatus()
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send(IPC.notion.changed, status)
  return status
}

/** Fetch from Notion now (one sync at a time). */
export function syncNotion(): Promise<NotionStatus> {
  if (!getAuth()) return Promise.resolve(getNotionStatus())
  syncing ??= (async () => {
    broadcast()
    try {
      await source.sync()
      lastError = undefined
    } catch (err) {
      lastError = err instanceof NotionError ? err.message : 'Syncing with Notion failed. Try again later.'
      console.warn('[notion] sync failed:', err instanceof Error ? err.message : err)
      if (err instanceof NotionError && err.kind === 'unauthorized' && !getAuth()?.refreshToken) {
        // The token is no good and can't be renewed: show "Connect Notion" again.
        forgetAuth()
      }
    } finally {
      syncing = null
    }
    await refreshTasks()
  })()
  return syncing.then(broadcast)
}

async function connectNotion(onConnected: () => void): Promise<NotionStatus> {
  lastError = undefined
  // Don't send the student to a browser page that can't work: offer the key instead.
  if (!(await checkOneClick())) {
    lastError = undefined
    return broadcast()
  }
  const pending = connect()
  broadcast()
  const result = await pending
  if (!result.ok) {
    if (!result.cancelled) lastError = result.message
    return broadcast()
  }
  onConnected()
  const status = await syncNotion()
  // First connect: the pup reads the new tasks and plans the day straight away.
  if (status.openTasks > 0) void makeAgenda()
  return status
}

/** Connect with the user's own Notion integration key, then fetch tasks and plan the day. */
async function connectNotionKey(key: string, onConnected: () => void): Promise<NotionStatus> {
  lastError = undefined
  const result = await connectWithKey(String(key ?? ''), baseUrl())
  if (!result.ok) {
    lastError = result.message
    return broadcast()
  }
  onConnected()
  const status = await syncNotion()
  if (status.openTasks > 0) void makeAgenda()
  return status
}

async function disconnectNotion(): Promise<NotionStatus> {
  cancelConnect()
  forgetAuth()
  source.clear()
  lastError = undefined
  await refreshTasks()
  return broadcast()
}

export function initNotion(options: { showMain: () => void }): void {
  loadAuth()
  source = new NotionTaskSource(() => api)
  registerTaskSource(source)

  ipcMain.handle(IPC.notion.status, () => getNotionStatus())
  ipcMain.handle(IPC.notion.connect, () => connectNotion(options.showMain))
  ipcMain.handle(IPC.notion.connectKey, (_e, key: string) => connectNotionKey(key, options.showMain))
  ipcMain.handle(IPC.notion.cancelConnect, () => {
    cancelConnect()
    return broadcast()
  })
  ipcMain.handle(IPC.notion.disconnect, () => disconnectNotion())
  ipcMain.handle(IPC.notion.sync, () => syncNotion())
  ipcMain.handle(IPC.notion.open, (_e, url: string) => {
    // Only Notion links, opened in the browser (or the Notion app, which claims them).
    if (/^https:\/\/(www\.)?notion\.(so|com)\//.test(String(url))) void shell.openExternal(String(url))
  })

  void checkOneClick().then(broadcast)
  if (getAuth()) void syncNotion()
  setInterval(() => void syncNotion(), SYNC_EVERY_MS)
}
