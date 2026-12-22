import { postEndpoint } from '../../lib/http.js'
import { redirectUri, requestTokens } from '../../lib/notion.js'
import { NotionRefreshRequest, NotionTokenRequest } from '../../lib/schemas.js'

// POST /api/notion/token {code} -> {accessToken, refreshToken, workspaceName, workspaceIcon, botId}
// POST /api/notion/token {refreshToken} -> new tokens (Notion rotates the refresh token)
const Request_ = NotionTokenRequest.or(NotionRefreshRequest)

export async function POST(request: Request): Promise<Response> {
  const redirect = redirectUri(request)
  return postEndpoint(Request_, (body) =>
    'code' in body
      ? requestTokens({ grant_type: 'authorization_code', code: body.code, redirect_uri: redirect })
      : requestTokens({ grant_type: 'refresh_token', refresh_token: body.refreshToken })
  )(request)
}
