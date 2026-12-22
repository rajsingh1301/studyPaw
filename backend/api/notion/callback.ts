import { page, unpackState } from '../../lib/notion.js'

// GET /api/notion/callback?code=&state= (from Notion) -> the app on 127.0.0.1:<port>.
// Only ever redirects to loopback, on the port the app put in the state.
export function GET(request: Request): Response {
  const url = new URL(request.url)
  const target = unpackState(url.searchParams.get('state'))
  if (!target) return page('Something went wrong', 'Please start “Connect Notion” again from StudyPaw.', 400)
  const back = new URL(`http://127.0.0.1:${target.port}/notion/callback`)
  back.searchParams.set('state', target.state)
  const code = url.searchParams.get('code')
  if (code) back.searchParams.set('code', code)
  else back.searchParams.set('error', url.searchParams.get('error') ?? 'access_denied')
  return Response.redirect(back.toString(), 302)
}
