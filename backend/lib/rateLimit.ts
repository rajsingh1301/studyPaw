/**
 * Basic per-IP fixed-window rate limiter, in memory.
 *
 * Vercel's Fluid Compute reuses function instances, so this catches bursts from
 * one client, but each instance has its own counts. For a hard global limit,
 * move the counter to a shared store (e.g. Redis from the Vercel Marketplace).
 */

const WINDOW_MS = 60_000
const hits = new Map<string, { count: number; resetAt: number }>()

export function limitPerMinute(): number {
  const n = Number(process.env.RATE_LIMIT_PER_MINUTE)
  return Number.isInteger(n) && n > 0 ? n : 30
}

/** Count one request; returns seconds to wait if over the limit, else 0. */
export function checkRateLimit(ip: string, now = Date.now()): number {
  if (hits.size > 10_000) {
    for (const [key, v] of hits) if (v.resetAt <= now) hits.delete(key)
  }
  const entry = hits.get(ip)
  if (!entry || entry.resetAt <= now) {
    hits.set(ip, { count: 1, resetAt: now + WINDOW_MS })
    return 0
  }
  entry.count += 1
  return entry.count > limitPerMinute() ? Math.ceil((entry.resetAt - now) / 1000) : 0
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  return forwarded?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown'
}
