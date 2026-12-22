import { app, type BrowserWindow } from 'electron'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Shared helpers for creating app windows.

const here = fileURLToPath(new URL('.', import.meta.url))

/** Absolute path of the preload script. */
export const preloadPath = join(here, '../preload/index.cjs')

/** A renderer entry: one per index.html under src/. */
export type WindowEntry = 'renderer' | 'overlay' | 'quiz'

/** Load one of the renderer entries in dev (Vite server) or prod (built files). */
export function loadEntry(win: BrowserWindow, entry: WindowEntry): void {
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) {
    void win.loadURL(`${devUrl}/${entry}/index.html`)
  } else {
    void win.loadFile(join(here, `../renderer/${entry}/index.html`))
  }
}
