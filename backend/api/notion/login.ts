import { authorizeUrl, notionConfig, packState, page, unpackState } from '../../lib/notion.js'

// GET /api/notion/login?port=<app's local port>&state=<random> -> Notion's consent page
// GET /api/notion/login?check=1 -> {configured: boolean} (the app asks before opening a browser)
export function GET(request: Request): Response {
  const url = new URL(request.url)
  const cfg = notionConfig()
  if (url.searchParams.has('check')) {
    return new Response(JSON.stringify({ configured: cfg !== null }), {
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
    })
  }
  if (!cfg) return page('Notion is not set up yet', 'The StudyPaw server has no Notion integration configured. You can keep using local tasks.', 503)
  const port = Number(url.searchParams.get('port'))
  const state = url.searchParams.get('state') ?? ''
  const packed = packState(port, state)
  if (!unpackState(packed)) return page('Something went wrong', 'Please start “Connect Notion” again from StudyPaw.', 400)
  return Response.redirect(authorizeUrl(request, cfg.clientId, packed), 302)
}
