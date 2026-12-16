import type {
  DayStat,
  DistractionEvent,
  QuizResult,
  QuizScore,
  SessionSummary,
  SiteStat,
  WeeklyReport,
  WindowInfo
} from '@shared/types'

// Pure report calculations (no Electron), so they're easy to test.

/** Points taken off the focus score per distraction (not counting ones marked "for study"). */
export const PENALTY_PER_DISTRACTION = 3

const SEPARATORS = / [-–—|·] /
const BROWSERS = /^(google chrome|chrome|mozilla firefox|firefox|safari|microsoft edge|edge|brave|opera|arc|vivaldi|chromium)$/i

/**
 * A short site/app name from a window title: sites usually put their name
 * last ("Lofi beats - YouTube", "Home / X"), browsers append themselves.
 * Falls back to the app name when the title is empty.
 */
export function siteName(win: WindowInfo): string {
  if (/ \/ X$/.test(win.title)) return 'X'
  const parts = win.title
    .split(SEPARATORS)
    .map((p) => p.trim())
    .filter((p) => p && !BROWSERS.test(p))
  return (parts.at(-1) ?? win.app ?? 'Unknown').slice(0, 40) || 'Unknown'
}

/** Overlap of a distraction with [from, to], in ms (open distractions run to `to`). */
function overlapMs(e: DistractionEvent, from: number, to: number): number {
  const start = Math.max(e.startedAt, from)
  const end = Math.min(e.endedAt ?? to, to)
  return Math.max(0, end - start)
}

/** Distractions that count against the user (not marked "for study"). */
export const counted = (events: DistractionEvent[]) => events.filter((e) => !e.overridden)

export function distractedMs(events: DistractionEvent[], from: number, to: number): number {
  return counted(events).reduce((sum, e) => sum + overlapMs(e, from, to), 0)
}

/** % of study time focused, minus a penalty per distraction, clamped to 0-100. */
export function focusScore(studyMs: number, distracted: number, distractionCount: number): number {
  if (studyMs <= 0) return 0
  const focusedPct = (100 * Math.max(0, studyMs - distracted)) / studyMs
  return Math.round(Math.min(100, Math.max(0, focusedPct - PENALTY_PER_DISTRACTION * distractionCount)))
}

export function topSites(events: DistractionEvent[], limit = 5, until = Date.now()): SiteStat[] {
  const bySite = new Map<string, SiteStat>()
  for (const e of counted(events)) {
    const site = siteName(e.window)
    const stat = bySite.get(site) ?? { site, count: 0, ms: 0 }
    stat.count += 1
    stat.ms += Math.max(0, (e.endedAt ?? until) - e.startedAt)
    bySite.set(site, stat)
  }
  return [...bySite.values()].sort((a, b) => b.ms - a.ms || b.count - a.count).slice(0, limit)
}

export function quizScore(results: QuizResult[]): QuizScore {
  const answered = results.filter((r) => !r.skipped)
  return {
    correct: answered.filter((r) => r.correct).length,
    answered: answered.length,
    skipped: results.length - answered.length
  }
}

/** Local calendar date YYYY-MM-DD. */
export function localDate(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number)
  return localDate(new Date(y!, m! - 1, d! + n).getTime())
}

/** Consecutive study days ending today (or yesterday, so the streak survives until you study today). */
export function streak(sessions: SessionSummary[], now = Date.now()): number {
  const days = new Set(sessions.map((s) => localDate(s.startedAt)))
  let day = localDate(now)
  if (!days.has(day)) day = addDays(day, -1)
  let count = 0
  while (days.has(day)) {
    count += 1
    day = addDays(day, -1)
  }
  return count
}

export const focusedMinutes = (s: SessionSummary) => Math.max(0, s.studyMs - s.distractedMs) / 60_000

export function weekly(sessions: SessionSummary[], now = Date.now()): WeeklyReport {
  const today = localDate(now)
  const dates = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))
  const inWeek = sessions.filter((s) => dates.includes(localDate(s.startedAt)))

  const days: DayStat[] = dates.map((date) => {
    const daySessions = inWeek.filter((s) => localDate(s.startedAt) === date)
    return {
      date,
      focusMinutes: Math.round(daySessions.reduce((sum, s) => sum + focusedMinutes(s), 0)),
      sessions: daySessions.length
    }
  })

  return {
    days,
    streak: streak(sessions, now),
    focusMinutes: days.reduce((sum, d) => sum + d.focusMinutes, 0),
    sessions: inWeek.length,
    avgFocusScore: inWeek.length
      ? Math.round(inWeek.reduce((sum, s) => sum + s.focusScore, 0) / inWeek.length)
      : null,
    topSites: topSites(inWeek.flatMap((s) => s.distractions), 5, now),
    overrides: inWeek.reduce((sum, s) => sum + s.overrides, 0),
    quiz: quizScore(inWeek.flatMap((s) => s.quizResults)),
    tasksCompleted: inWeek.reduce((sum, s) => sum + s.tasksCompleted.length, 0)
  }
}
