import { z } from 'zod'
import { AiConfigError, AiInvalidOutputError, AiRateLimitError } from './ai.js'
import { checkAppKey } from './auth.js'
import { checkRateLimit, clientIp } from './rateLimit.js'

const MAX_BODY_BYTES = 32 * 1024

/** An error with its own HTTP status and friendly message (anything that isn't an AI error). */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string
  ) {
    super(message)
  }
}

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers }
  })
}

function error(status: number, code: string, message: string, extra: Record<string, unknown> = {}, headers = {}): Response {
  return json({ error: { code, message, ...extra } }, status, headers)
}

/**
 * Wrap a POST endpoint: checks X-App-Key, per-IP rate limit, parses and
 * validates the JSON body with `schema`, and turns errors into friendly
 * JSON responses.
 */
export function postEndpoint<S extends z.ZodType>(
  schema: S,
  run: (body: z.infer<S>) => Promise<unknown>
): (request: Request) => Promise<Response> {
  return async (request) => {
    const auth = checkAppKey(request)
    if (auth === 'missing-config') return error(500, 'server_misconfigured', 'APP_KEY is not set on the server.')
    if (auth === 'denied') return error(401, 'unauthorized', 'Missing or invalid X-App-Key header.')

    const { wait, scope } = await checkRateLimit(clientIp(request))
    if (wait > 0) {
      const message =
        scope === 'minute'
          ? `Too many requests. Try again in ${wait}s.`
          : 'The daily AI limit is used up. AI features will work again tomorrow.'
      return error(429, scope === 'minute' ? 'rate_limited' : 'daily_limit', message, { retryAfterSeconds: wait }, {
        'retry-after': String(wait)
      })
    }

    const raw = await request.text()
    if (raw.length > MAX_BODY_BYTES) return error(413, 'too_large', 'Request body is too large.')
    let data: unknown
    try {
      data = JSON.parse(raw || '{}')
    } catch {
      return error(400, 'bad_json', 'Request body must be JSON.')
    }
    const parsed = schema.safeParse(data)
    if (!parsed.success) return error(400, 'invalid_request', z.prettifyError(parsed.error))

    try {
      return json(await run(parsed.data))
    } catch (err) {
      if (err instanceof HttpError) return error(err.status, err.code, err.message)
      if (err instanceof AiRateLimitError) {
        const retry = err.retryAfterSeconds ?? 30
        // A wait of hours means a quota or credit is used up, not a short spike.
        const quota = retry > 3600
        return error(
          429,
          quota ? 'ai_quota' : 'ai_busy',
          quota
            ? 'The AI limit is used up for now. AI features will work again later.'
            : 'The AI is getting a lot of requests right now. Give it a moment and try again.',
          { retryAfterSeconds: retry },
          { 'retry-after': String(retry) }
        )
      }
      if (err instanceof AiInvalidOutputError) {
        console.error('[ai] invalid output after retry:', err.details)
        return error(502, 'ai_bad_output', 'The AI gave an unusable answer. Please try again.')
      }
      if (err instanceof AiConfigError) {
        console.error('[ai] config:', err.message)
        return error(500, 'server_misconfigured', 'The AI is not set up on the server yet.')
      }
      console.error('[api] unexpected error:', err)
      return error(502, 'ai_failed', 'Something went wrong talking to the AI. Please try again.')
    }
  }
}

/** For any method other than POST. */
export function methodNotAllowed(): Response {
  return error(405, 'method_not_allowed', 'Use POST.', {}, { allow: 'POST' })
}
