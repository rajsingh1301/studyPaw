/**
 * Rate limits, so an extracted APP_KEY can't burn the free AI quota:
 *   - per IP per minute     (RATE_LIMIT_PER_MINUTE, default 30): bursts
 *   - per IP per day        (DAILY_LIMIT_PER_IP, default 300): one heavy user or script
 *   - whole backend per day (DAILY_LIMIT_TOTAL, default 5000): the free-tier budget
 * Days are UTC.
 *
 * Counts live in memory here. Vercel's Fluid Compute reuses function instances,
 * so this catches bursts from one client, but each instance has its own counts.
 */

export type LimitScope = 'minute' | 'ipDay' | 'totalDay'

export interface LimitResult {
  /** Seconds to wait, or 0 if the request may go ahead. */
  wait: number
  scope?: LimitScope
}

const MINUTE_MS = 60_000
const DAY_MS = 24 * 60 * MINUTE_MS

function envInt(name: string, fallback: number): number {
  const n = Number(process.env[name])
  return Number.isInteger(n) && n > 0 ? n : fallback
}

export const limitPerMinute = () => envInt('RATE_LIMIT_PER_MINUTE', 30)
export const limitPerIpDay = () => envInt('DAILY_LIMIT_PER_IP', 300)
export const limitTotalDay = () => envInt('DAILY_LIMIT_TOTAL', 5000)

/** Fixed windows: the current window's number and the seconds until it ends. */
export function windowOf(sizeMs: number, now: number): { id: number; secondsLeft: number } {
  const id = Math.floor(now / sizeMs)
  return { id, secondsLeft: Math.ceil(((id + 1) * sizeMs - now) / 1000) }
}

/** Which limit (if any) these counts are over, checked from the longest wait down. */
export function verdict(counts: { minute: number; ipDay: number; totalDay: number }, now: number): LimitResult {
  const day = windowOf(DAY_MS, now).secondsLeft
  if (counts.totalDay > limitTotalDay()) return { wait: day, scope: 'totalDay' }
  if (counts.ipDay > limitPerIpDay()) return { wait: day, scope: 'ipDay' }
  if (counts.minute > limitPerMinute()) return { wait: windowOf(MINUTE_MS, now).secondsLeft, scope: 'minute' }
  return { wait: 0 }
}

/** The counter keys for one request. */
export function keysFor(ip: string, now: number): { minute: string; ipDay: string; totalDay: string } {
  const m = windowOf(MINUTE_MS, now).id
  const d = windowOf(DAY_MS, now).id
  return { minute: `rl:m:${m}:${ip}`, ipDay: `rl:d:${d}:${ip}`, totalDay: `rl:t:${d}` }
}

// ---------- In-memory counters ----------

const memory = new Map<string, { count: number; expiresAt: number }>()

function bump(key: string, ttlMs: number, now: number): number {
  const entry = memory.get(key)
  if (!entry || entry.expiresAt <= now) {
    memory.set(key, { count: 1, expiresAt: now + ttlMs })
    return 1
  }
  entry.count += 1
  return entry.count
}

function countInMemory(ip: string, now: number): { minute: number; ipDay: number; totalDay: number } {
  if (memory.size > 20_000) {
    for (const [key, v] of memory) if (v.expiresAt <= now) memory.delete(key)
  }
  const keys = keysFor(ip, now)
  return {
    minute: bump(keys.minute, MINUTE_MS, now),
    ipDay: bump(keys.ipDay, DAY_MS, now),
    totalDay: bump(keys.totalDay, DAY_MS, now)
  }
}

/** Count one request and say whether it's over a limit. */
export async function checkRateLimit(ip: string, now = Date.now()): Promise<LimitResult> {
  return verdict(countInMemory(ip, now), now)
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  return forwarded?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown'
}
