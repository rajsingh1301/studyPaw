// Placeholder: Notion OAuth callback (Notion connector comes later via the
// app's TaskSource interface). Will exchange ?code= for a token using
// NOTION_CLIENT_ID / NOTION_CLIENT_SECRET env vars, which stay on the server.
export function GET(): Response {
  return new Response(JSON.stringify({ error: { code: 'not_implemented', message: 'Notion connection is coming soon.' } }), {
    status: 501,
    headers: { 'content-type': 'application/json' }
  })
}
