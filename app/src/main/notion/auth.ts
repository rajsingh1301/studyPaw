import { app, safeStorage, shell } from 'electron'
import { randomBytes } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import { notionLoginUrl, notionToken, type NotionTokenData } from '../ai/client'
import { dataPath, readJson, writeJson } from '../storage/jsonFile'

// "Connect Notion": one click for the user.
//   1. listen on 127.0.0.1:<random port>
//   2. open the backend's /api/notion/login in the browser -> Notion's own page,
//      where the user picks the pages/databases to share and clicks Allow
//   3. the backend sends the browser back to 127.0.0.1:<port>/notion/callback?code
//   4. the code is exchanged (by the backend, which holds the secret) for tokens
// Tokens are encrypted with the OS keychain (safeStorage) before touching disk.

const CONNECT_TIMEOUT_MS = 5 * 60_000
const file = () => dataPath('notion-auth.json')

export interface NotionAuth {
  accessToken: string
  refreshToken: string | null
  workspaceName: string | null
  botId: string
  connectedAt: number
  /** Notion sign-in (OAuth) or the user's own integration key. */
  method?: 'oauth' | 'key'
}

let auth: NotionAuth | null = null
/** Encryption unavailable (rare, some Linux setups): keep the token in memory only. */
let memoryOnly = false

export function loadAuth(): NotionAuth | null {
  const raw = readJson(file()) as { enc?: string } | undefined
  if (!raw?.enc || !safeStorage.isEncryptionAvailable()) return (auth = null)
  try {
    auth = JSON.parse(safeStorage.decryptString(Buffer.from(raw.enc, 'base64'))) as NotionAuth
  } catch {
    auth = null
  }
  return auth
}

export const getAuth = () => auth

function saveAuth(next: NotionAuth | null): void {
  auth = next
  if (!next) return writeJson(file(), {})
  if (safeStorage.isEncryptionAvailable()) {
    writeJson(file(), { enc: safeStorage.encryptString(JSON.stringify(next)).toString('base64') })
  } else {
    memoryOnly = true
    console.warn('[notion] OS encryption unavailable: the Notion token is kept in memory only')
  }
}

export function forgetAuth(): void {
  saveAuth(null)
}

export const isMemoryOnly = () => memoryOnly

function fromTokens(t: NotionTokenData, previous?: NotionAuth | null): NotionAuth {
  return {
    accessToken: t.accessToken,
    // Notion rotates refresh tokens; keep the old one if none came back.
    refreshToken: t.refreshToken ?? previous?.refreshToken ?? null,
    workspaceName: t.workspaceName ?? previous?.workspaceName ?? null,
    botId: t.botId || previous?.botId || '',
    connectedAt: previous?.connectedAt ?? Date.now()
  }
}

let refreshing: Promise<boolean> | null = null

/** After a 401: swap the refresh token for a new access token (one at a time). */
export function refreshAuth(): Promise<boolean> {
  const current = auth
  if (!current?.refreshToken) return Promise.resolve(false)
  refreshing ??= notionToken({ refreshToken: current.refreshToken })
    .then((res) => {
      if (!res.ok) return false
      saveAuth(fromTokens(res.data, current))
      return true
    })
    .finally(() => (refreshing = null))
  return refreshing
}

// ---------- Connect with a key ----------
// No server setup needed: the user makes their own "internal integration" in
// Notion, pastes its key here, and shares their task pages with it.

const KEY_PATTERN = /^(ntn_|secret_)[A-Za-z0-9]{20,}$/

export async function connectWithKey(rawKey: string, apiBase: string): Promise<ConnectResult> {
  const key = rawKey.trim()
  if (!KEY_PATTERN.test(key)) {
    return { ok: false, message: 'That doesn\'t look like a Notion key. It starts with “ntn_”: copy it from your integration in Notion.' }
  }
  let res: Response
  try {
    res = await fetch(new URL('/v1/users/me', apiBase), {
      headers: { authorization: `Bearer ${key}`, 'notion-version': '2026-12-01' },
      signal: AbortSignal.timeout(15_000)
    })
  } catch {
    return { ok: false, message: "Can't reach Notion. Check your internet connection and try again." }
  }
  if (res.status === 401 || res.status === 403) {
    return { ok: false, message: 'Notion didn\'t accept that key. Copy it again from your integration (“Internal Integration Secret”).' }
  }
  if (!res.ok) return { ok: false, message: `Notion had a problem (${res.status}). Try again in a minute.` }
  const me = (await res.json().catch(() => ({}))) as { id?: string; bot?: { workspace_name?: string } }
  const next: NotionAuth = {
    accessToken: key,
    refreshToken: null,
    workspaceName: me.bot?.workspace_name ?? null,
    botId: me.id ?? '',
    connectedAt: Date.now(),
    method: 'key'
  }
  saveAuth(next)
  return { ok: true, auth: next }
}

// ---------- Connect ----------

const PAGE = (title: string, message: string) =>
  `<!doctype html><meta charset="utf-8"><title>StudyPaw</title><body style="font:16px system-ui;background:#fdf8f1;color:#2b2118;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center;max-width:420px"><div style="font-size:48px">🐾</div><h1 style="font-size:22px">${title}</h1><p>${message}</p></div>`

export type ConnectResult = { ok: true; auth: NotionAuth } | { ok: false; cancelled?: boolean; message: string }

let pending: { server: Server; finish: (r: ConnectResult) => void } | null = null

export const isConnecting = () => pending !== null

export function cancelConnect(): void {
  pending?.finish({ ok: false, cancelled: true, message: 'Connecting to Notion was cancelled.' })
}

/** Run the browser sign-in. Resolves when the user allows, denies, cancels or it times out. */
export function connect(): Promise<ConnectResult> {
  if (pending) cancelConnect()
  const state = randomBytes(24).toString('base64url')

  return new Promise<ConnectResult>((resolve) => {
    let done = false
    const server = createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      if (url.pathname !== '/notion/callback' || url.searchParams.get('state') !== state) {
        res.writeHead(404).end()
        return
      }
      const code = url.searchParams.get('code')
      if (!code) {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(PAGE('Not connected', 'Notion access was not allowed. You can close this tab and try again from StudyPaw.'))
        finish({ ok: false, message: 'Notion access was not allowed.' })
        return
      }
      void notionToken({ code }).then((result) => {
        if (result.ok) {
          const next: NotionAuth = { ...fromTokens(result.data), method: 'oauth' }
          saveAuth(next)
          const where = next.workspaceName ? ` to ${next.workspaceName}` : ''
          res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(PAGE(`Connected${where}!`, 'You can close this tab and go back to StudyPaw. Your pup is reading your tasks.'))
          finish({ ok: true, auth: next })
        } else {
          res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(PAGE('Something went wrong', `${result.error.message} You can close this tab.`))
          finish({ ok: false, message: result.error.message })
        }
      })
    })

    const timer = setTimeout(() => finish({ ok: false, message: 'Connecting to Notion timed out. Please try again.' }), CONNECT_TIMEOUT_MS)

    function finish(result: ConnectResult): void {
      if (done) return
      done = true
      clearTimeout(timer)
      pending = null
      // Let the browser receive its page before closing.
      setTimeout(() => server.close(), 1000)
      resolve(result)
    }

    pending = { server, finish }
    server.on('error', () => finish({ ok: false, message: "Couldn't start the Notion sign-in. Please try again." }))
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : 0
      const url = notionLoginUrl(port, state)
      // Dev/testing only: log the sign-in URL instead of opening a browser.
      if (!app.isPackaged && process.env.STUDYPAW_NO_BROWSER) console.log(`[notion] sign-in URL: ${url}`)
      else void shell.openExternal(url)
    })
  })
}
