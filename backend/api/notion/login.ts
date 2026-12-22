import { authorizeUrl, notionConfig, packState, page, unpackState } from '../../lib/notion.js'

// GET /api/notion/login?port=<app's local port>&state=<random> -> Notion's consent page
export function GET(request: Request): Response {
  const url = new URL(request.url)
  const cfg = notionConfig()
  if (!cfg) return page('Notion is not set up yet', 'The StudyPaw server has no Notion integration configured. You can keep using local tasks.', 503)
  const port = Number(url.searchParams.get('port'))
  const state = url.searchParams.get('state') ?? ''
  const packed = packState(port, state)
  if (!unpackState(packed)) return page('Something went wrong', 'Please start “Connect Notion” again from StudyPaw.', 400)
  return Response.redirect(authorizeUrl(request, cfg.clientId, packed), 302)
}
