import { createHash, timingSafeEqual } from 'node:crypto'

const sha = (s: string) => createHash('sha256').update(s).digest()

export type AuthResult = 'ok' | 'missing-config' | 'denied'

/** Check the X-App-Key header against the APP_KEY env var (constant-time). */
export function checkAppKey(request: Request): AuthResult {
  const expected = process.env.APP_KEY
  if (!expected) return 'missing-config'
  const given = request.headers.get('x-app-key') ?? ''
  return timingSafeEqual(sha(given), sha(expected)) ? 'ok' : 'denied'
}
