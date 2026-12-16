import type { Accessory, RewardsState } from '@shared/types'

// Reward rules (pure, no Electron).
//   XP:      1 per focused minute, +5 for a full session, +10 per correct quiz answer
//   Levels:  level n starts at 25·n·(n-1) total XP  (L2 50, L3 150, L4 300, L5 500, L6 750 …)
//   Unlocks: hat L2, scarf L3, glasses L4, bowtie L5
//   Streak:  consecutive days with at least one full study session

export const XP_PER_FOCUSED_MINUTE = 1
export const XP_FULL_SESSION = 5
export const XP_CORRECT_ANSWER = 10

export const UNLOCKS: { accessory: Accessory; level: number }[] = [
  { accessory: 'hat', level: 2 },
  { accessory: 'scarf', level: 3 },
  { accessory: 'glasses', level: 4 },
  { accessory: 'bowtie', level: 5 }
]

/** Total XP needed to reach `level`. */
export const xpForLevel = (level: number) => 25 * level * (level - 1)

export function levelFor(xp: number): number {
  let level = 1
  while (xp >= xpForLevel(level + 1)) level += 1
  return level
}

/** What's saved on disk; the rest of RewardsState is derived. */
export interface StoredRewards {
  xp: number
  streakDays: number
  lastStudyDate?: string
  equipped: Accessory[]
  lastGain?: { xp: number; reason: string; at: number }
  /** Sessions whose quiz answers were already counted. */
  quizAwarded: string[]
}

export const EMPTY: StoredRewards = { xp: 0, streakDays: 0, equipped: [], quizAwarded: [] }

/** Local calendar date YYYY-MM-DD. */
export function localDate(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function dayBefore(date: string): string {
  const [y, m, d] = date.split('-').map(Number)
  return localDate(new Date(y!, m! - 1, d! - 1).getTime())
}

/** Streak as of today: kept through yesterday (you can still study today), broken after that. */
export function currentStreak(s: StoredRewards, now = Date.now()): number {
  const today = localDate(now)
  return s.lastStudyDate === today || s.lastStudyDate === dayBefore(today) ? s.streakDays : 0
}

export function unlockedAt(level: number): Accessory[] {
  return UNLOCKS.filter((u) => level >= u.level).map((u) => u.accessory)
}

export function view(s: StoredRewards, now = Date.now()): RewardsState {
  const level = levelFor(s.xp)
  const next = UNLOCKS.find((u) => u.level > level)
  const unlocked = unlockedAt(level)
  return {
    xp: s.xp,
    level,
    streakDays: currentStreak(s, now),
    ...(s.lastStudyDate ? { lastStudyDate: s.lastStudyDate } : {}),
    studiedToday: s.lastStudyDate === localDate(now),
    levelStartXp: xpForLevel(level),
    nextLevelXp: xpForLevel(level + 1),
    unlocked,
    equipped: s.equipped.filter((a) => unlocked.includes(a)),
    ...(next ? { nextUnlock: { accessory: next.accessory, level: next.level, xpToGo: xpForLevel(next.level) - s.xp } } : {}),
    ...(s.lastGain ? { lastGain: s.lastGain } : {})
  }
}

/**
 * Add XP; newly unlocked accessories are equipped automatically.
 * Returns the new state and what was unlocked.
 */
export function addXp(s: StoredRewards, xp: number, reason: string, now = Date.now()): { next: StoredRewards; unlocked: Accessory[] } {
  if (xp <= 0) return { next: s, unlocked: [] }
  const before = unlockedAt(levelFor(s.xp))
  const total = s.xp + xp
  const unlocked = unlockedAt(levelFor(total)).filter((a) => !before.includes(a))
  return {
    next: { ...s, xp: total, equipped: [...s.equipped, ...unlocked], lastGain: { xp, reason, at: now } },
    unlocked
  }
}

/** A full study session today: extend (or start) the streak. */
export function recordFullSession(s: StoredRewards, now = Date.now()): StoredRewards {
  const today = localDate(now)
  if (s.lastStudyDate === today) return s
  const streakDays = s.lastStudyDate === dayBefore(today) ? s.streakDays + 1 : 1
  return { ...s, streakDays, lastStudyDate: today }
}

/** Seconds of happy wag at the start of a session, by streak. */
export function cheerSeconds(streak: number): number {
  if (streak >= 7) return 8
  if (streak >= 3) return 5
  if (streak >= 1) return 2
  return 0
}
