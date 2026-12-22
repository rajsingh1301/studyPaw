import { HttpError } from './http.js'

// Notion OAuth for the desktop app (public integration). The client secret
// stays here; the app gets the user's own access token back over HTTPS.
//
// Flow (no custom URL scheme, no server-side storage):
//   1. The app listens on 127.0.0.1:<port> and opens /api/notion/login?port=&state=
//   2. /login sends the browser to Notion's consent page (the user picks pages)
//   3. Notion returns to /api/notion/callback, which forwards ?code to the app's port
//   4. The app POSTs the code to /api/notion/token; this exchanges it for tokens
// The code is single-use and worthless without the secret, so it can pass
// through localhost; the token itself never appears in a URL.

export const NOTION_VERSION = '2026-12-01'
const apiBase = () => (process.env.NOTION_API_URL || 'https://api.notion.com').replace(/\/$/, '')

export function notionConfig(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.NOTION_CLIENT_ID
  const clientSecret = process.env.NOTION_CLIENT_SECRET
  return clientId && clientSecret ? { clientId, clientSecret } : null
}

/** Must match a redirect URI registered for the integration in Notion, character for character. */
export function redirectUri(request: Request): string {
  return process.env.NOTION_REDIRECT_URI || `${new URL(request.url).origin}/api/notion/callback`
}

/** "<port>.<app state>": the port the app listens on travels inside Notion's state parameter. */
export function packState(port: number, state: string): string {
  return `${port}.${state}`
}

export function unpackState(packed: string | null): { port: number; state: string } | null {
  const m = /^(\d{4,5})\.([A-Za-z0-9_-]{16,128})$/.exec(packed ?? '')
  if (!m) return null
  const port = Number(m[1])
  return port >= 1024 && port <= 65535 ? { port, state: m[2]! } : null
}

export function authorizeUrl(request: Request, clientId: string, state: string): string {
  const url = new URL(`${apiBase()}/v1/oauth/authorize`)
  url.searchParams.set('client_id', clientId)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('owner', 'user')
  url.searchParams.set('redirect_uri', redirectUri(request))
  url.searchParams.set('state', state)
  return url.toString()
}

export interface NotionTokens {
  accessToken: string
  refreshToken: string | null
  workspaceName: string | null
  workspaceIcon: string | null
  botId: string
}

/** POST /v1/oauth/token with either an authorization code or a refresh token. */
export async function requestTokens(body: Record<string, string>): Promise<NotionTokens> {
  const cfg = notionConfig()
  if (!cfg) throw new HttpError(503, 'notion_not_configured', 'Notion is not set up on the server yet.')
  let res: Response
  try {
    res = await fetch(`${apiBase()}/v1/oauth/token`, {
      method: 'POST',
      headers: {
        authorization: `Basic ${Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString('base64')}`,
        'content-type': 'application/json',
        accept: 'application/json',
        'notion-version': NOTION_VERSION
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000)
    })
  } catch {
    throw new HttpError(502, 'notion_unreachable', "Couldn't reach Notion. Please try again.")
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok || typeof data.access_token !== 'string') {
    console.warn('[notion] token request failed:', res.status, data.error ?? data.code)
    if (data.error === 'invalid_grant' || data.code === 'invalid_grant') {
      throw new HttpError(401, 'notion_expired', "The Notion sign-in didn't go through or has expired. Please connect Notion again.")
    }
    throw new HttpError(502, 'notion_failed', 'Notion refused the connection. Please try connecting again.')
  }
  return {
    accessToken: data.access_token,
    refreshToken: typeof data.refresh_token === 'string' ? data.refresh_token : null,
    workspaceName: typeof data.workspace_name === 'string' ? data.workspace_name : null,
    workspaceIcon: typeof data.workspace_icon === 'string' ? data.workspace_icon : null,
    botId: String(data.bot_id ?? '')
  }
}

/** A small, friendly HTML page for the browser tab. */
export function page(title: string, message: string, status = 200): Response {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
  return new Response(
    `<!doctype html><meta charset="utf-8"><title>StudyPaw</title><body style="font:16px system-ui;background:#fdf8f1;color:#2b2118;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center;max-width:420px"><div style="font-size:48px">🐾</div><h1 style="font-size:22px">${esc(title)}</h1><p>${esc(message)}</p></div>`,
    { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } }
  )
}
